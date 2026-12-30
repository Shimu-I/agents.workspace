import fs from "node:fs";
import { extractText, getDocumentProxy } from "unpdf";
import { inputBudget, provider } from "./llm.ts";
import { TooMuch } from "./talk.ts";
import type { Desk } from "./engine.ts";
import { filePath, type Job, type Role } from "./store.ts";
import { convert, summarise, verify } from "./documents.ts";
import { fetchBook, lookUp, quote } from "./shelf.ts";
import { abstracts, findPapers, review } from "./research.ts";
import { collectNews, pickNews, writeNews } from "./news.ts";

interface Work { title: string; role: Role; output: string; automatic?: boolean; /** Department staff who always does this step. */ agent?: string; run(desk: Desk): Promise<string> }

/** A local model needs roughly 15 seconds per page, so long papers are declined politely. */
const maxLocalPages = 30, lightPages = 10;

const honest = "Honesty rule: the resume must stay true. If the job wants a skill the resume does not show, never say to add it to the resume. Instead write: \"Only add this if you really have it. If not, learn it first.\"";

/** Names, tools and numbers in the "After" lines that the real resume never mentions. */
export function notInResume(plan: string, resume: string): string[] {
  const known = new Set(resume.toLowerCase().match(/[a-z0-9+#]+/g));
  const found = new Set<string>();
  let after = false;
  for (const line of plan.split("\n")) {
    if (/^\W*after\b/i.test(line)) after = true;
    else if (/^\W*before\b/i.test(line) || /^\s*#/.test(line)) after = false;
    if (!after) continue;
    const content = line.replace(/^\W*after\W*/i, "").replace(/\[[^\]]*\]/g, "");
    // Skip a sentence's first word, which is capitalized anyway, unless it looks like a tool name.
    for (const m of content.matchAll(/[A-Za-z0-9][\w+#]*/g)) {
      const word = m[0];
      const startsSentence = /(^|[.!?:]\s+|[-*"“]\s*)$/.test(content.slice(0, m.index));
      const special = /\d/.test(word) || /[a-z][A-Z]|[A-Z]{2}|[+#]/.test(word) || (/^[A-Z]/.test(word) && !startsSentence);
      if (special && !known.has(word.toLowerCase())) found.add(word);
    }
  }
  return [...found];
}

const material = (label: string, text: string) => `<material name="${label}">\n${text}\n</material>`;

/** Turn an uploaded PDF or text file into plain text, with page markers for PDFs. */
async function uploaded(desk: Desk, name: string): Promise<string> {
  if (desk.has(`${name}.txt`)) return desk.read(`${name}.txt`);
  if (!desk.has(`${name}.pdf`)) return "";
  const pdf = await getDocumentProxy(new Uint8Array(fs.readFileSync(filePath(desk.job.id, `${name}.pdf`))));
  const { text } = await extractText(pdf, { mergePages: false });
  if (text.join("").trim().length < 50) throw new Error("This PDF has no readable text. It is probably a scan, which isn't supported yet.");
  return text.map((page, i) => `## Page ${i + 1}\n\n${page.trim()}`).join("\n\n");
}

function split(text: string, size: number): string[] {
  const parts: string[] = [];
  while (text.length > size) {
    let cut = text.lastIndexOf("\n## Page ", size);
    if (cut < size / 2) cut = text.lastIndexOf(" ", size);
    if (cut < size / 2) cut = size;
    parts.push(text.slice(0, cut));
    text = text.slice(cut);
  }
  return [...parts, text];
}

export const workflows: Record<Job["kind"], Work[]> = {
  paper: [
    {
      title: "Turn the PDF into markdown", role: "researcher", output: "paper.md", automatic: true,
      async run(desk) {
        desk.note("Text is copied exactly from the PDF. Equations, tables and figures may look wrong.");
        return uploaded(desk, "input");
      },
    },
    {
      title: "Summarize and question it", role: "reviewer", output: "summary.md",
      async run(desk) {
        let source = desk.read("paper.md");
        if (source.length > inputBudget) {
          // Too long for one read: take notes page by page. Code adds the page numbers, so they are always right.
          let pages = source.split(/^## Page (?=\d+$)/m).filter((p) => p.trim());
          if (desk.job.light && pages.length > lightPages) {
            desk.note(`Lighter version: only ${lightPages} of ${pages.length} pages were read (the first ${lightPages - 2} and the last 2).`);
            pages = [...pages.slice(0, lightPages - 2), ...pages.slice(-2)];
          } else if (pages.length > maxLocalPages) {
            throw new TooMuch(`I'm sorry, ${pages.length} pages is too much for me on this computer. It would take about ${Math.round(pages.length / 4)} minutes or more. May I read a lighter version of ${lightPages} pages instead?`);
          }
          const notes: string[] = [];
          for (const [i, page] of pages.entries()) {
            desk.progress(`Reading page ${i + 1} of ${pages.length}`);
            const number = source.startsWith("## Page ") ? ` (p. ${parseInt(page)})` : "";
            for (const part of split(page.replace(/^\d+\n/, ""), inputBudget)) {
              const note = await desk.ask(`Take short notes on this page of a document: claims, method, numbers, limitations. At most 4 bullets, one line each. Skip background and repeated text. If there is nothing important, write "- Nothing new".\n\n${material("page", part)}`, { quiet: true });
              for (const line of note.split("\n")) if (/^\s*([-*•]|\d+[.)])\s/.test(line) && !/nothing new/i.test(line)) notes.push(line.trimEnd() + number);
            }
          }
          if (!notes.length) throw new Error("No useful notes came out of this document. Press Retry.");
          source = desk.fit(notes.join("\n"), 0.9);
        }
        desk.progress("Writing the summary");
        return desk.ask(`Summarize this document with these headings:\n## In one sentence\n## Main claims\n## Method\n## Results\n## Weaknesses and open questions\nAfter every claim and number, copy its page from the material, like (p. 3). Never guess a page.\n\n${material("document", source)}`);
      },
    },
    {
      title: "Explain it simply", role: "planner", output: "explained.md",
      run: (desk) => desk.ask(`Help a curious beginner understand this document. Use these headings:\n## The big idea\n## Key terms (explain each in one line)\n## How it works, step by step\n## What to read next in the document (name the pages)\n\n${material("summary from your teammate", desk.read("summary.md"))}\n\n${material("start of the document", inputBudget > 100_000 ? desk.fit(desk.read("paper.md"), 0.9) : desk.read("paper.md").slice(0, 5000))}`),
    },
  ],
  resume: [
    {
      title: "Match resume to job", role: "researcher", output: "match.md",
      async run(desk) {
        const resume = await uploaded(desk, "input");
        desk.write("resume.md", resume);
        return desk.ask(`List every requirement in the job description. Make a markdown table with columns: Requirement | Evidence in the resume (quote it) | Match (Strong, Partial or Missing). If the resume says nothing about it, write "Not mentioned" and Missing.\n\n${material("job description", desk.fit(desk.read("job.txt"), 0.45))}\n\n${material("resume", desk.fit(resume, 0.5))}`);
      },
    },
    {
      title: "Find what is wrong", role: "reviewer", output: "review.md",
      run: (desk) => desk.ask(`Review this resume for this job. Use these headings:\n## What works\n## Biggest problems (most important first)\n## Missing or unclear\n## Weak wording (quote the line and say why it is weak)\n${honest}\n\n${material("requirement match from your teammate", desk.fit(desk.read("match.md"), 0.4))}\n\n${material("resume", desk.fit(desk.read("resume.md"), 0.55))}`),
    },
    {
      title: "Write the improvement plan", role: "planner", output: "improvements.md",
      async run(desk) {
        desk.note("Check every suggested line before you use it. Keep only what is true about you.");
        const resume = desk.read("resume.md");
        const task = `Write an improvement plan for this resume. Use these headings:\n## Do these first (top 3)\n## Suggested rewrites\nFor each rewrite use two lines, starting with **Before:** and **After:**.\n## Questions for you\nRewrites may only use facts already in the resume. Never add skills, numbers, tools or experience. Where a number would help, write [add number] and ask for it under Questions.\n${honest}\n\n${material("review from your teammate", desk.fit(desk.read("review.md"), 0.4))}\n\n${material("resume", desk.fit(resume, 0.55))}`;
        let plan = await desk.ask(task);
        let invented = notInResume(plan, resume);
        if (invented.length) {
          desk.progress("Rewriting: some lines were not true to the resume");
          plan = await desk.ask(`${task}\n\nThe resume does NOT mention: ${invented.join(", ")}. Do not use these words in any After line.`);
          invented = notInResume(plan, resume);
        }
        return invented.length
          ? `**Warning: the suggested rewrites mention things that are not in your resume: ${invented.join(", ")}.** Remove them unless they are true.\n\n${plan}`
          : plan;
      },
    },
  ],
  news: [
    { title: "Collect the news", role: "researcher", agent: "n1", output: "stories.md", automatic: true, run: collectNews },
    { title: "Pick and check", role: "reviewer", agent: "n2", output: "picks.md", run: pickNews },
    { title: "Write the newsletter", role: "planner", agent: "n3", output: "report.md", run: writeNews },
  ],
  document: [
    { title: "Convert to markdown", role: "researcher", agent: "d1", output: "document.md", automatic: true, run: convert },
    { title: "Summarise each section", role: "planner", agent: "d2", output: "sections.md", run: summarise },
    { title: "Check and make the report", role: "reviewer", agent: "d3", output: "report.md", run: verify },
  ],
  research: [
    { title: "Find papers", role: "researcher", agent: "r1", output: "papers.md", automatic: true, run: findPapers },
    { title: "Analyse the abstracts", role: "researcher", agent: "r2", output: "abstracts.md", run: abstracts },
    { title: "Write the literature review", role: "planner", agent: "r3", output: "report.md", run: review },
  ],
  custom: [
    {
      title: "Do the task", role: "researcher", output: "result.md",
      async run(desk) {
        const text = await uploaded(desk, "input");
        if (provider === "ollama" && text.length > inputBudget && !desk.job.light) {
          throw new TooMuch("I'm sorry, this file is too long for me to read in one go, and I don't want to miss parts of it. May I work on just the first part instead?");
        }
        // First a walk to the library: is there something in your own books about this?
        const found = text.length > inputBudget * 0.8 ? [] : lookUp(`${desk.job.title} ${desk.job.instructions}`, 4, desk.job.id);
        if (found.length) { fetchBook(desk.step.agentId!, found[0]); desk.note(`Looked in your library: ${[...new Set(found.map((f) => f.title))].join(", ")}.`); }
        return desk.ask(`Your task from your manager:\n${desk.job.instructions}${text ? `\n\n${material("file", desk.fit(text, 0.8))}` : ""}${quote(found)}`);
      },
    },
  ],
};
