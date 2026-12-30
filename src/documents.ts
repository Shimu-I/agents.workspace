import fs from "node:fs";
import { getDocumentProxy } from "unpdf";
import type { Desk } from "./engine.ts";
import { inputBudget, provider } from "./llm.ts";
import { filePath } from "./store.ts";
import { renderDoc } from "./report.ts";
import { TooMuch } from "./talk.ts";

interface Section { title: string; page: number; text: string; summary?: string[]; removed?: string[] }
const material = (label: string, text: string) => `<material name="${label}">\n${text}\n</material>`;
const maxLocal = 14, lightSections = 6;

/** Step 1, plain code: PDF to markdown. Bigger text becomes a heading. Problems are listed, never hidden. */
export async function convert(desk: Desk): Promise<string> {
  if (desk.has("input.txt")) return desk.read("input.txt");
  const pdf = await getDocumentProxy(new Uint8Array(fs.readFileSync(filePath(desk.job.id, "input.pdf"))));
  const pages: { text: string; size: number }[][] = [], sizes = new Map<number, number>();
  for (let n = 1; n <= pdf.numPages; n++) {
    desk.progress(`Converting page ${n} of ${pdf.numPages}`);
    const { items } = await (await pdf.getPage(n)).getTextContent(), lines: { text: string; size: number }[] = [];
    let text = "", size = 0;
    const end = () => { const t = text.replace(/\s+/g, " ").trim(); if (t) lines.push({ text: t, size }); text = ""; size = 0; };
    for (const it of items as { str?: string; height?: number; hasEOL?: boolean }[]) {
      if (it.str === undefined) continue;
      const h = Math.round((it.height ?? 0) * 2) / 2;
      text += it.str; if (it.str.trim()) { size = Math.max(size, h); sizes.set(h, (sizes.get(h) ?? 0) + it.str.length); }
      if (it.hasEOL) end();
    }
    end(); pages.push(lines);
  }
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10;
  if (pages.flat().map((l) => l.text).join("").length < 50) throw new Error("This PDF has no readable text. It is probably a scan, which isn't supported yet.");
  const empty: number[] = [], broken: number[] = [];
  // The same line at the top or bottom of most pages is a running header, not content.
  const edges = new Map<string, number>(); for (const p of pages) for (const l of new Set([p[0]?.text, p.at(-1)?.text])) if (l) edges.set(l.replace(/\d+/g, "#"), (edges.get(l.replace(/\d+/g, "#")) ?? 0) + 1);
  const repeated = (t: string) => pages.length > 3 && (edges.get(t.replace(/\d+/g, "#")) ?? 0) > pages.length / 2;
  const out = pages.map((lines, i) => {
    const kept = lines.filter((l) => !repeated(l.text)), all = kept.map((l) => l.text).join(" ");
    if (all.length < 80) empty.push(i + 1);
    if ((all.match(/\uFFFD|\(cid:\d+\)/g)?.length ?? 0) > 3) broken.push(i + 1);
    let md = "", para = "";
    const flush = () => { if (para) md += `${para}\n\n`; para = ""; };
    for (const l of kept) {
      const heading = l.text.length < 110 && /[A-Za-z]{3}/.test(l.text) && (l.size > body * 1.12 || /^(\d+(\.\d+)*\.?\s+[A-Z][\w ,:-]{2,60}|abstract|introduction|references|conclusions?|acknowledge?ments)$/i.test(l.text));
      // A long heading can wrap over two lines. Join them again.
      if (heading && !para && /^[a-z]/.test(l.text) && /^#{2,3} .+\n\n$/.test(md.slice(md.lastIndexOf("\n#") + 1))) { md = `${md.trimEnd()} ${l.text}\n\n`; continue; }
      if (heading) { flush(); md += `${l.size > body * 1.45 ? "##" : "###"} ${l.text}\n\n`; }
      else if (/^([•▪–-]|\d+[.)]|\[\d+\])\s/.test(l.text)) { flush(); para = l.text.replace(/^[•▪–]/, "-"); }
      else para = para.endsWith("-") && /^[a-z]/.test(l.text) ? para.slice(0, -1) + l.text : `${para} ${l.text}`.trim();
    }
    flush();
    return `<!-- page ${i + 1} -->\n\n${md.trim()}`;
  });
  const md = out.join("\n\n"), plain = md.replace(/<!--.*?-->/g, "");
  if (empty.length) desk.note(`Almost no text on page ${empty.join(", ")}. It may be a picture. Please check the PDF.`);
  if (broken.length) desk.note(`Some letters could not be read on page ${broken.join(", ")}.`);
  const tables = new Set(plain.match(/\bTable \d+/g)).size, figures = new Set(plain.match(/\b(Figure|Fig\.) \d+/g)).size;
  if (tables || figures) desk.note(`The document names ${tables} tables and ${figures} figures. Text inside them is kept, but the layout may be lost.`);
  desk.note(`Checked ${pages.length} pages, ${plain.split(/\s+/).length} words, ${(plain.match(/^#{2,3} /gm) ?? []).length} headings.`);
  return md;
}

/** Cut the markdown at its headings. Tiny parts join the one before, and references are left out. */
function sections(md: string): Section[] {
  const list: Section[] = []; let page = 1, now: Section = { title: "Beginning", page: 1, text: "" };
  for (const line of md.split("\n")) {
    const p = line.match(/^<!-- page (\d+) -->$/); if (p) { page = Number(p[1]); continue; }
    const h = line.match(/^#{1,3} (.+)/);
    if (h) { if (now.text.trim()) list.push(now); now = { title: h[1]!.slice(0, 120), page, text: "" }; } else now.text += `${line}\n`;
  }
  if (now.text.trim()) list.push(now);
  const out: Section[] = [];
  for (const s of list) {
    if (/^(\d+\.?\s*)?(references|bibliography)/i.test(s.title)) break;
    const last = out.at(-1);
    if (last && (s.text.length < 350 || last.text.length < 350) && last.text.length + s.text.length < 6000) last.text += `\n${s.title}\n${s.text}`;
    else for (let i = 0; i < s.text.length; i += 9000) out.push({ ...s, title: i ? `${s.title} (continued)` : s.title, text: s.text.slice(i, i + 9000) });
  }
  return out;
}

/** Step 2: a short summary of every section. */
export async function summarise(desk: Desk): Promise<string> {
  let list = sections(desk.read("document.md"));
  if (desk.job.light && list.length > lightSections) { desk.note(`Lighter version: ${lightSections} of ${list.length} sections, the longest ones.`); const keep = new Set([...list].sort((a, b) => b.text.length - a.text.length).slice(0, lightSections)); list = list.filter((s) => keep.has(s)); }
  else if (provider === "ollama" && list.length > maxLocal) throw new TooMuch(`I'm sorry, ${list.length} sections is too much for me on this computer. May I do the ${lightSections} longest sections instead?`);
  for (const [i, s] of list.entries()) {
    desk.progress(`Section ${i + 1} of ${list.length}`);
    const { points } = JSON.parse(await desk.ask(`Summarise this section of a document in 2 to 4 short points. Keep important names and numbers exactly as written. Use only what is in the section.\n\n${material(s.title, s.text.slice(0, inputBudget * 0.8))}`, { schema: { type: "object", properties: { points: { type: "array", items: { type: "string" } } }, required: ["points"], additionalProperties: false } })) as { points: string[] };
    s.summary = points.map((p) => p.replace(/\s+/g, " ").replace(/^[-*•]\s*/, "").trim()).filter(Boolean).slice(0, 5);
  }
  desk.write("sections.json", JSON.stringify(list));
  return `# Section summaries\n\n${list.map((s) => `## ${s.title}\n\nFrom page ${s.page}\n\n${s.summary!.map((p) => `- ${p}`).join("\n")}`).join("\n\n")}`;
}

/** Numbers and names in a sentence that the original section never mentions. */
export function unsupported(point: string, source: string): string[] {
  const known = source.toLowerCase().replace(/(\d),(?=\d{3})/g, "$1");
  const words = new Set(known.match(/[a-z0-9.+#-]+/g)?.map((w) => w.replace(/\.$/, "")));
  const numbers = (point.replace(/(\d),(?=\d{3})/g, "$1").match(/\d+(\.\d+)?/g) ?? []).filter((n) => !new RegExp(`(^|[^\\d.])${n.replace(".", "\\.")}(?![\\d]|\\.\\d)`).test(known));
  const names = [...point.matchAll(/(?<=[a-z,] )([A-Z][A-Za-z0-9-]{2,})/g)].map((m) => m[1]!).filter((w) => !words.has(w.toLowerCase()) && !known.includes(w.toLowerCase()));
  return [...new Set([...numbers, ...names])];
}

/** Step 3: compare with the original, fix or remove what is not supported, then make the PDF. */
export async function verify(desk: Desk): Promise<string> {
  const list = JSON.parse(desk.read("sections.json")) as Section[];
  let fixed = 0, removed = 0, checked = 0;
  for (const [i, s] of list.entries()) {
    desk.progress(`Checking section ${i + 1} of ${list.length}`);
    const good: string[] = [];
    for (const p of s.summary ?? []) {
      checked++;
      const wrong = unsupported(p, `${s.title} ${s.text}`);
      if (!wrong.length) { good.push(p); continue; }
      const again = (await desk.ask(`This sentence says something that is not in the source: "${p}"\nNot found in the source: ${wrong.join(", ")}.\nWrite one corrected sentence using only the source. Plain text.\n\n${material(s.title, s.text.slice(0, inputBudget * 0.7))}`, { quiet: true })).split("\n")[0]!.replace(/^[-*"“]\s*|["”]$/g, "").trim();
      if (again && !unsupported(again, `${s.title} ${s.text}`).length) { good.push(again); fixed++; } else { (s.removed ??= []).push(p); removed++; }
    }
    s.summary = good;
  }
  desk.note(`Compared ${checked} points with the original: ${checked - fixed - removed} matched, ${fixed} corrected, ${removed} removed.`);
  desk.note("The check compares names and numbers with the PDF. Please still read important parts yourself.");
  const title = desk.job.title.replace(/\.(pdf|txt|md)$/i, "");
  const md = `# ${title}\n\nA summary of every section. Page numbers point to the original PDF.\n\n${list.filter((s) => s.summary?.length).map((s) => `## ${s.title}\n\nPage ${s.page}\n\n${s.summary!.map((p) => `- ${p}`).join("\n")}`).join("\n\n")}\n\n## How this was checked\n\n- ${checked} points compared with the original text\n- ${fixed} corrected, ${removed} removed because the original does not say it`;
  desk.progress("Making the PDF");
  desk.write("report.pdf", await renderDoc(md));
  return md;
}
