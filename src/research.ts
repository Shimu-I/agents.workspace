import { XMLParser } from "fast-xml-parser";
import { extractText, getDocumentProxy } from "unpdf";
import fs from "node:fs";
import type { Desk } from "./engine.ts";
import { inputBudget, provider } from "./llm.ts";
import { renderDoc } from "./report.ts";
import { filePath } from "./store.ts";

interface Paper { title: string; authors: string[]; date: string; venue: string; doi: string; url: string; pdf?: string; abstract: string; found: string; goal?: string; method?: string; findings?: string; limits?: string; read?: string }
const local = provider === "ollama";
const list = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
const clean = (s: unknown) => String(typeof s === "object" && s ? (s as any)["#text"] ?? "" : s ?? "").replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const get = async (url: string) => { const r = await fetch(url, { signal: AbortSignal.timeout(30_000), headers: { "user-agent": "agents-workspace (local research tool)" } }); if (!r.ok) throw new Error(`status ${r.status}`); return r; };
const cell = (v: string) => { const safe = /^[=+@\t-]/.test(v) ? `'${v}` : v; return `"${safe.replace(/"/g, '""')}"`; }; // a sheet must never run text as a formula
/** A table file that opens in Google Sheets and Excel. */
export const csv = (head: string[], rows: string[][]) => `\uFEFF${[head, ...rows].map((r) => r.map((v) => cell(v ?? "")).join(",")).join("\r\n")}`;
const words = (t: string) => new Set(t.toLowerCase().match(/[a-z0-9]{3,}/g)?.filter((w) => !["the", "and", "for", "with", "from", "about", "papers", "paper", "research", "find", "review", "literature", "using", "recent", "latest"].includes(w)));

async function arxiv(topic: string, n: number): Promise<Paper[]> {
  const q = [...words(topic)].slice(0, 6).map((w) => `all:${w}`).join(" AND ");
  const xml = new XMLParser({ ignoreAttributes: false }).parse(await (await get(`https://export.arxiv.org/api/query?search_query=${encodeURIComponent(q)}&max_results=${n}&sortBy=relevance`)).text());
  return list<any>(xml.feed?.entry).map((e) => { const url = clean(e.id).replace("http:", "https:"); return { title: clean(e.title), authors: list<any>(e.author).map((a) => clean(a.name)), date: clean(e.published).slice(0, 10), venue: clean(e["arxiv:journal_ref"]) || "arXiv", doi: clean(e["arxiv:doi"]), url, pdf: url.replace("/abs/", "/pdf/"), abstract: clean(e.summary), found: "arXiv" }; });
}
async function crossref(topic: string, n: number): Promise<Paper[]> {
  const { message } = (await (await get(`https://api.crossref.org/works?query.bibliographic=${encodeURIComponent([...words(topic)].join(" "))}&rows=${n}&filter=type:journal-article&select=DOI,title,author,issued,container-title,URL,abstract`)).json()) as any;
  return message.items.map((m: any) => ({ title: clean(m.title?.[0]), authors: list<any>(m.author).map((a) => [a.given, a.family].filter(Boolean).join(" ")), date: (m.issued?.["date-parts"]?.[0] ?? []).filter(Boolean).map((x: number) => String(x).padStart(2, "0")).join("-"), venue: clean(m["container-title"]?.[0]), doi: m.DOI ?? "", url: m.URL ?? "", abstract: clean(m.abstract).replace(/^abstract\s*/i, ""), found: "Crossref" }));
}
const same = (p: Paper) => p.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 80);

/** Step 1, plain code: search, remove duplicates, and save a table. */
export async function findPapers(desk: Desk): Promise<string> {
  const topic = desk.job.instructions ?? "", want = words(topic);
  if (!want.size) throw new Error("Please write the topic in English words, for example: graph neural networks for traffic.");
  desk.progress("Searching arXiv and Crossref");
  const results = await Promise.allSettled([arxiv(topic, 15), crossref(topic, 15)]);
  results.forEach((r, i) => { if (r.status === "rejected") desk.note(`Could not search ${["arXiv", "Crossref"][i]}: ${r.reason?.message ?? r.reason}`); });
  const all = results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])).filter((p) => p.title && /^https?:/.test(p.url));
  const seen = new Set<string>(), unique = all.filter((p) => { const keys = [same(p), p.doi.toLowerCase()].filter(Boolean); if (keys.some((k) => seen.has(k))) return false; keys.forEach((k) => seen.add(k)); return true; });
  // How many of your topic words a paper really mentions. Unrelated papers are left out.
  const fit = (p: Paper) => { const t = `${p.title} ${p.title} ${p.abstract}`.toLowerCase(); return [...want].filter((w) => t.includes(w.replace(/s$/, ""))).length / want.size + (p.abstract ? 0.15 : 0); };
  const papers = unique.map((p) => ({ p, f: fit(p) })).filter((x) => x.f >= 0.5).sort((a, b) => b.f - a.f).slice(0, 12).map((x) => x.p);
  if (!papers.length) throw new Error("I found no papers that fit this topic. Try other or fewer words.");
  desk.note(`Found ${all.length} papers, removed ${all.length - unique.length} duplicates, and kept the ${papers.length} that fit best.`);
  desk.write("papers.json", JSON.stringify(papers));
  desk.write("papers.csv", csv(["Title", "Authors", "Date", "Venue", "DOI", "URL", "Found in"], papers.map((p) => [p.title, p.authors.join("; "), p.date, p.venue, p.doi, p.url, p.found])));
  return `# Papers about ${topic}\n\n| No. | Title | Authors | Date | Where |\n|---|---|---|---|---|\n${papers.map((p, i) => `| ${i + 1} | [${p.title.replace(/[|[\]]/g, " ")}](${p.url}) | ${p.authors.slice(0, 3).join(", ").replace(/\|/g, " ")}${p.authors.length > 3 ? " and others" : ""} | ${p.date} | ${p.venue.replace(/\|/g, " ")} |`).join("\n")}`;
}

const fields = { goal: "Goal", method: "Method", findings: "Findings", limits: "Limits" } as const;
const facts = { type: "object", properties: Object.fromEntries(Object.keys(fields).map((k) => [k, { type: "string" }])), required: Object.keys(fields), additionalProperties: false };
const ask = `"goal": the problem and the goal. "method": how they did it, with the data they used. "findings": the main result. "limits": limits the authors name. One short sentence each. If the text does not say it, write "Not stated". Never guess.`;

/** Step 2: abstracts, matched to their papers. A missing abstract is marked, never invented. */
export async function abstracts(desk: Desk): Promise<string> {
  const papers = JSON.parse(desk.read("papers.json")) as Paper[], max = desk.job.light ? 4 : local ? 7 : 12, missing = papers.filter((p) => p.abstract.length < 150);
  const use = papers.filter((p) => p.abstract.length >= 150).slice(0, max);
  for (const [i, p] of use.entries()) { desk.progress(`Abstract ${i + 1} of ${use.length}`); Object.assign(p, JSON.parse(await desk.ask(`Read this abstract. ${ask}\n\n<material>\n${p.title}\n\n${p.abstract.slice(0, 4000)}\n</material>`, { schema: facts }))); }
  if (missing.length) desk.note(`${missing.length} papers have no abstract in the databases. They are marked "Not available".`);
  if (papers.length - missing.length > use.length) desk.note(`Analysed the first ${use.length} abstracts. The others are in the table without notes.`);
  desk.write("papers.json", JSON.stringify(papers));
  desk.write("abstracts.csv", csv(["Title", "DOI", "URL", "Abstract", ...Object.values(fields)], papers.map((p) => [p.title, p.doi, p.url, p.abstract.length >= 150 ? p.abstract : "Not available", p.goal ?? "", p.method ?? "", p.findings ?? "", p.limits ?? ""])));
  return `# Abstracts\n\n${papers.map((p, i) => `## ${i + 1}. ${p.title}\n\n${p.goal ? (Object.keys(fields) as (keyof typeof fields)[]).map((k) => `- **${fields[k]}:** ${p[k]}`).join("\n") : p.abstract.length >= 150 ? "Not analysed. The abstract is in the table." : "Abstract not available."}\n\n[Open the paper](${p.url})`).join("\n\n")}`;
}

/** Step 3: read full papers where we can, compare them, and write the review. Code adds the references. */
export async function review(desk: Desk): Promise<string> {
  const papers = JSON.parse(desk.read("papers.json")) as Paper[], ready = papers.filter((p) => p.goal), full = ready.filter((p) => p.pdf).slice(0, desk.job.light ? 1 : local ? 2 : 6);
  const readPdf = async (data: Uint8Array) => (await extractText(await getDocumentProxy(data), { mergePages: false })).text;
  if (desk.has("input.pdf")) {
    desk.progress("Reading your PDF");
    const text = await readPdf(new Uint8Array(fs.readFileSync(filePath(desk.job.id, "input.pdf"))));
    const mine: Paper = { title: "Your PDF", authors: [], date: "", venue: "Added by you", doi: "", url: "", abstract: "", found: "you", read: `${text.length} pages` };
    Object.assign(mine, JSON.parse(await desk.ask(`Read these parts of a paper. ${ask}\n\n<material>\n${`${text.slice(0, 2).join("\n")}\n...\n${text.slice(-3).join("\n")}`.slice(0, inputBudget * 0.85)}\n</material>`, { schema: facts }))); ready.unshift(mine);
  }
  for (const [i, p] of full.entries()) {
    desk.progress(`Reading paper ${i + 1} of ${full.length}`);
    try {
      const pages = await readPdf(new Uint8Array(await (await get(p.pdf!)).arrayBuffer())), end = pages.findIndex((t, n) => n > 2 && /\bReferences\b/.test(t)), body = end > 0 ? pages.slice(0, end + 1) : pages;
      const part = local ? `${body.slice(0, 2).join("\n")}\n...\n${body.slice(-2).join("\n")}` : body.join("\n");
      Object.assign(p, JSON.parse(await desk.ask(`Read this paper. ${ask}\n\n<material>\n${part.slice(0, inputBudget * 0.85)}\n</material>`, { schema: facts })), { read: local ? "start and end of the full text" : "full text" });
    } catch (e) { desk.note(`Could not read the full text of "${p.title.slice(0, 60)}". I used its abstract.`); }
  }
  if (!ready.length) throw new Error("None of these papers has an abstract or text I can read. Try another topic.");
  const table = ready.map((p, i) => `[${i + 1}] ${p.title}. Goal: ${p.goal} Method: ${p.method} Findings: ${p.findings} Limits: ${p.limits}`).join("\n");
  desk.progress("Comparing the papers");
  let text = await desk.ask(`Write a literature review about "${desk.job.instructions}" using only these notes about ${ready.length} papers. Point to papers by number, like [2]. Use these headings:\n## Overview\n## What they have in common\n## How they differ\n## Research gaps\n## Ideas for future work\nDo not add a reference list, and never mention a paper that is not in the notes.\n\n<material>\n${desk.fit(table, 0.8)}\n</material>`);
  text = text.replace(/\n#+ *references[\s\S]*$/i, "");
  let wrong = 0; text = text.replace(/\[(\d+)\]/g, (all, n) => (Number(n) >= 1 && Number(n) <= ready.length ? all : (wrong++, "")));
  if (wrong) desk.note(`Removed ${wrong} references to papers that do not exist.`);
  desk.note(`Read ${full.filter((p) => p.read).length} papers beyond the abstract${local ? " (start and end only, because the local AI model has limited memory)" : ""}. The rest is based on abstracts.`);
  const md = `# Literature review: ${desk.job.instructions}\n\n${text.trim()}\n\n## Paper by paper\n\n${ready.map((p, i) => `### [${i + 1}] ${p.title}\n\n${(Object.keys(fields) as (keyof typeof fields)[]).map((k) => `- **${fields[k]}:** ${p[k]}`).join("\n")}\n- **Based on:** ${p.read ?? "abstract only"}`).join("\n\n")}\n\n## References\n\n${ready.map((p, i) => `${i + 1}. ${p.authors.slice(0, 6).join(", ")}${p.authors.length > 6 ? " and others" : ""}${p.authors.length ? ". " : ""}${p.title}. ${p.venue}${p.date ? `, ${p.date.slice(0, 4)}` : ""}.${p.doi ? ` DOI: ${p.doi}.` : ""}${p.url ? ` [Link](${p.url})` : ""}`).join("\n")}`;
  desk.progress("Making the PDF");
  desk.write("report.pdf", await renderDoc(md));
  return md;
}
