import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { filePath, state } from "./store.ts";

const names: Record<string, string> = { ".pdf": "PDF", ".md": "Text", ".txt": "Text", ".csv": "Table" };
const topics: Record<string, string> = { paper: "Papers", document: "Documents", research: "Research", news: "News", resume: "Resume", custom: "Other work" };
const cache = new Map<string, { time: number; hash: string; text: string }>();

/** Every document in the office, with where it came from. Read from the real files, so it is always up to date. */
export function library(query = "") {
  const seen = new Map<string, string>(), found = [], want = query.toLowerCase().split(/\s+/).filter(Boolean);
  for (const job of [...state.jobs].reverse()) {
    const dir = path.dirname(filePath(job.id, "x.x"));
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      const type = names[path.extname(name)], file = path.join(dir, name);
      if (!type) continue;
      const { mtimeMs, size } = fs.statSync(file);
      let c = cache.get(file);
      if (!c || c.time !== mtimeMs) { const data = fs.readFileSync(file); cache.set(file, c = { time: mtimeMs, hash: createHash("sha1").update(data).digest("hex"), text: type === "PDF" ? "" : data.toString("utf8").slice(0, 400_000) }); }
      const step = job.steps.find((s) => s.output === name || (name === "report.pdf" && s.output === "report.md") || (name === "papers.csv" && s.output === "papers.md") || (name === "abstracts.csv" && s.output === "abstracts.md"));
      const copyOf = seen.get(c.hash); if (!copyOf) seen.set(c.hash, `${job.title}: ${name}`);
      const title = step ? step.title : name.startsWith("input") ? "Original file" : name.replace(/\.\w+$/, "").replace(/[-_]/g, " ");
      if (want.length && !want.every((w) => `${job.title} ${title} ${name} ${c.text}`.toLowerCase().includes(w))) continue;
      const at = want.length ? c.text.toLowerCase().indexOf(want[0]!) : -1;
      found.push({ job: job.id, step: step ? job.steps.indexOf(step) : undefined, name, type, title, from: job.title, topic: topics[job.kind], by: step?.agentName ?? "You", at: new Date(mtimeMs).toISOString(), size, links: new Set(c.text.match(/https?:\/\/[^\s)"<>\]]+/g)).size, copyOf, bit: at >= 0 ? c.text.slice(Math.max(0, at - 60), at + 120).replace(/\s+/g, " ") : undefined });
    }
  }
  return found.sort((a, b) => b.at.localeCompare(a.at));
}
