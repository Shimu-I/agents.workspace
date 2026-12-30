import fs from "node:fs";
import { did } from "./activity.ts";
import { emailReady, renderDoc, sendFiles } from "./report.ts";
import { filePath, hasFile, readFile, save, state, writeFile, type Agent, type Job } from "./store.ts";
import { assistant, leaderOf, rooms, teamOf, type Team } from "./teams.ts";

/** "Send that to me", "email me the report", "give me the PDF". */
export const wantsFile = (t: string) => /\b(send|e-?mail|deliver|forward|share)\b.{0,45}\b(to me|me|my (pc|laptop|computer|e-?mail|inbox))\b/i.test(t)
  || /\b(give|get|bring|hand)\b.{0,12}\bme\b.{0,30}\b(pdf|report|files?|results?|deliverables?|finished work)\b/i.test(t);

const finished = (j: Job) => ["done", "approved"].includes(j.steps.at(-1)!.status) && j.steps.at(-1)!.output.endsWith(".md");
const list = (l: string[]) => l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l.at(-1)}`;

/** One clean PDF of the finished work. Departments and the news already make one. For other work, all parts are put together. */
async function pdfOf(job: Job): Promise<string> {
  if (hasFile(job.id, "report.pdf")) return "report.pdf";
  const parts = job.steps.filter((s) => !s.automatic && ["done", "approved"].includes(s.status) && hasFile(job.id, s.output)), one = parts.length === 1;
  const people = [...new Set(job.steps.map((s) => s.agentName).filter((n): n is string => Boolean(n)))];
  const body = parts.map((s) => { const text = readFile(job.id, s.output).trim(); return one ? text.replace(/^# .+\n+/, "") : `## ${s.title}\n\n${text.replace(/^# .+\n+/, "").replace(/^(#{1,3}) /gm, (_m, h: string) => `${h.length > 1 ? "####" : "###"} `)}`; }).join("\n\n");
  writeFile(job.id, "deliverable.pdf", await renderDoc(`# ${job.title}\n\nMade by ${list(people)}\n\n${body}`));
  return "deliverable.pdf";
}

/** The team sends finished work to your laptop, and to your email when it is set up. Returns what they say. */
export async function deliver(who: Agent | Team | "all", words = "", only?: string): Promise<{ from: string; text: string }> {
  const agent = typeof who === "object" ? who : undefined, team = agent ? teamOf(agent) : who as Team | "all", ids = new Set(state.agents.filter((a) => team === "all" || teamOf(a) === team).map((a) => a.id));
  const from = agent ?? (team === "all" ? undefined : leaderOf(state.agents, team)), sender = from?.id ?? assistant.id;
  const ready = state.jobs.filter((j) => (only ? j.id === only : j.steps.some((s) => (agent && !agent.room ? s.agentId === agent.id : ids.has(s.agentId ?? "")))) && finished(j));
  if (!ready.length) return { from: sender, text: state.jobs.some((j) => j.steps.some((s) => s.agentId && ids.has(s.agentId) && s.status === "working")) ? "I'm sorry, our work is not finished yet. I will tell you when it is ready." : "I'm sorry, we have no finished work to send yet." };
  const known = ready.filter((j) => words.toLowerCase().includes(j.title.toLowerCase())), jobs = known.length ? known : /\b(all|everything|every)\b/i.test(words) ? ready.slice(0, 10) : ready.slice(0, 1);
  const files: { filename: string; content: Buffer }[] = [];
  for (const job of jobs) {
    const name = await pdfOf(job), at = new Date().toISOString();
    state.inbox = [{ id: `${job.id}-${Date.now().toString(36)}`, at, job: job.id, name, title: job.title, team, from: sender }, ...state.inbox.filter((x) => x.job !== job.id)].slice(0, 100);
    files.push({ filename: `${job.title.replace(/[^\p{L}\p{N} ,-]+/gu, " ").trim().slice(0, 70) || "report"}.pdf`, content: fs.readFileSync(filePath(job.id, name)) });
  }
  const what = jobs.length === 1 ? `"${jobs[0]!.title}"` : `${jobs.length} PDFs`, place = team === "all" ? "team" : team === "office" ? "team office" : rooms[team];
  let mail = "The email settings are still empty, so I could not send a copy by email.";
  if (emailReady) {
    try { await sendFiles(jobs.length === 1 ? jobs[0]!.title : `Finished work from the ${place}`, `Hello,\n\nHere is the finished work you asked for. The PDF is attached.\n\nKind regards,\n${from?.name ?? assistant.name}`, files); mail = "A copy is in your email too."; for (const x of state.inbox) if (jobs.some((j) => j.id === x.job)) x.emailed = true; }
    catch (e) { mail = `The email did not work: ${e instanceof Error ? e.message : e}`; }
  }
  for (const j of jobs) did(sender, "sent", `Sent the PDF of ${j.title} to your laptop${state.inbox.some((x) => x.job === j.id && x.emailed) ? " and email" : ""}`, j.id);
  save();
  return { from: sender, text: `Of course. ${what} ${jobs.length === 1 ? "is" : "are"} on your laptop now, under From my team. ${mail}` };
}
