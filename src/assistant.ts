import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { did } from "./activity.ts";
import { post } from "./chat.ts";
import { isRunning } from "./engine.ts";
import { ask, model, provider } from "./llm.ts";
import { now } from "./performance.ts";
import { emailReady } from "./report.ts";
import { conversations, record, state, type Work } from "./store.ts";
import { manners, say } from "./talk.ts";
import { assistant, rooms } from "./teams.ts";

/** Something that needs you. "where" is a file and line when it is a mistake in the code. */
export interface Problem { key: string; level: "problem" | "notice"; title: string; where?: string; detail: string; fix: string; since: string; job?: string; step?: number }
const found = new Map<string, Problem>();
/** Mistakes that happened while the app was running. They stay until you say they are solved, or the file changes. */
const crashes = new Map<string, Problem>();
const root = path.resolve(".");

/** What an error means, in simple words. */
function explain(message: string): [string, string] {
  const rules: [RegExp, string, string][] = [
    [/SyntaxError|Unexpected (token|identifier|end)|Invalid or unexpected|missing \)|expected\.$/i, "There is a typing mistake in the code, so this file cannot run.", "Open the file at this line and look for a missing bracket, comma or quote."],
    [/is not defined|Cannot find name/i, "The code uses a name that does not exist.", "Check the spelling of the name, or add the missing import."],
    [/Cannot read propert|undefined \(reading|null \(reading|possibly '?(undefined|null)/i, "The code expected something that was not there.", "Check that the value exists before this line uses it."],
    [/is not a function/i, "The code calls something that is not a function.", "Check the name of the function and where it comes from."],
    [/not assignable|does not exist on type|Argument of type/i, "Two parts of the code do not fit together.", "Compare the names and types on this line with where they are defined."],
    [/Cannot find module|ERR_MODULE_NOT_FOUND|Failed to fetch dynamically/i, "A file or package is missing.", "Run npm install, and check the file name in the import."],
    [/EADDRINUSE/i, "Another program already uses this port.", "Close the other copy of the app, or change PORT in the .env file."],
    [/ENOSPC/i, "The disk is full.", "Free some disk space."],
    [/fetch failed|ENOTFOUND|ETIMEDOUT|network/i, "The internet or a website did not answer.", "Check the internet connection and try again."],
  ];
  const hit = rules.find(([r]) => r.test(message));
  return hit ? [hit[1], hit[2]] : ["Something in the code went wrong.", "Open the file at this line, or copy this message to an AI helper."];
}

const spot = (stack: string) => stack.match(/(?:file:\/\/)?[^\s()]*?((?:src|public)\/[\w.-]+):(\d+)/) ?? stack.match(/\/([\w-]+\.js):(\d+)/);
/** Record a mistake from the server or the page. */
export function crash(error: unknown, from: "server" | "page", at?: { file: string; line: number }, loaded = Infinity) {
  const text = error instanceof Error ? `${error.name}: ${error.message}` : String(error).slice(0, 400), stack = error instanceof Error ? error.stack ?? "" : "", s = spot(stack);
  const file = at?.file ? `public/${path.basename(at.file)}` : s ? (s[1]!.includes("/") ? s[1]! : `public/${s[1]}`) : undefined, where = file && `${file}:${at?.line ?? s?.[2]}`;
  const [title, fix] = explain(text), key = `crash ${where ?? `${from} ${text.slice(0, 80)}`}`; // one line of code is one problem
  if (file && fs.existsSync(file) && fs.statSync(file).mtimeMs > loaded) return; // that page still runs the old code
  if (!crashes.has(key)) crashes.set(key, { key, level: "problem", title, where, detail: text, fix, since: new Date().toISOString() });
  if (crashes.size > 20) crashes.delete(crashes.keys().next().value!);
  look();
}
export function solved(key: string) { crashes.delete(key); found.delete(key); }

const run = (file: string, args: string[]) => new Promise<string>((ok) => execFile(file, args, { cwd: root, timeout: 90_000 }, (_e, out, err) => ok(`${out}\n${err}`)));
let checked = "", code: Problem[] = [], checking = false;
/** Check every source file when one of them changed. */
async function checkCode() {
  if (checking) return;
  const files = ["src", "public"].flatMap((d) => fs.readdirSync(d).filter((f) => /\.(ts|js)$/.test(f)).map((f) => `${d}/${f}`)), stamp = files.map((f) => `${f}${fs.statSync(f).mtimeMs}`).join();
  if (stamp === checked) return;
  checking = true;
  try {
    const list: Problem[] = [], add = (where: string, message: string) => { const [title, fix] = explain(message); list.push({ key: `code ${where} ${message.slice(0, 60)}`, level: "problem", title, where, detail: message, fix, since: new Date().toISOString() }); };
    if (fs.existsSync("node_modules/typescript/bin/tsc")) for (const m of (await run(process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit", "--pretty", "false"])).matchAll(/^(\S+?)\((\d+),\d+\): error \w+: (.+)$/gm)) add(`${m[1]}:${m[2]}`, m[3]!);
    for (const f of files.filter((f) => f.startsWith("public/"))) { const out = await run(process.execPath, ["--check", f]), line = out.match(new RegExp(`${path.basename(f).replace(".", "\\.")}:(\\d+)`)), error = out.match(/^\w*Error: .+$/m); if (error) add(`${f}:${line?.[1] ?? 1}`, error[0]); }
    // A changed file may have fixed an earlier crash, so forget the ones in it.
    const old = new Map(checked.split(",").map((x) => [x.replace(/[\d.]+$/, ""), x]));
    if (checked) for (const f of files) if (old.get(f) !== `${f}${fs.statSync(f).mtimeMs}`) for (const [k, p] of crashes) if (p.where?.startsWith(f)) crashes.delete(k);
    code = list.slice(0, 12); checked = stamp;
  } finally { checking = false; look(); }
}

let ai = "";
async function checkModel() {
  if (provider === "claude") { ai = process.env.ANTHROPIC_API_KEY ? "" : "key"; return; }
  try {
    const { models } = await (await fetch(`${process.env.OLLAMA_URL || "http://127.0.0.1:11434"}/api/tags`, { signal: AbortSignal.timeout(8000) })).json() as { models: { name: string }[] };
    ai = models.some((m) => m.name === model || m.name === `${model}:latest`) ? "" : "missing";
  } catch { ai = "off"; }
}

const told = new Set<string>();
/** Look at everything again. New problems are said out loud once, in one sentence. */
export function look() {
  const list: Problem[] = [...code, ...crashes.values()], since = new Date().toISOString(), add = (p: Omit<Problem, "since">) => list.push({ ...p, since: found.get(p.key)?.since ?? since });
  if (ai === "off") add({ key: "ai off", level: "problem", title: "The AI model is not running, so nobody can work or answer.", detail: "Can't reach Ollama.", fix: "Start it with: ollama serve" });
  if (ai === "missing") add({ key: "ai missing", level: "problem", title: `The AI model ${model} is not installed.`, detail: "Ollama runs, but it does not have this model.", fix: `Install it with: ollama pull ${model}` });
  if (ai === "key") add({ key: "ai key", level: "problem", title: "The Claude key is missing, so nobody can work.", detail: "ANTHROPIC_API_KEY is empty.", fix: "Add the key in the .env file, then restart the app." });
  for (const job of state.jobs) for (const [i, s] of job.steps.entries()) if (s.status === "failed" && !s.tooMuch && !isRunning(job.id) && !job.steps.slice(0, i).some((p) => p.status === "failed")) add({ key: `job ${job.id} ${i} ${s.error}`, level: "problem", title: `${s.agentName ?? "The team"} could not finish "${job.title}".`, detail: s.error ?? "", fix: "Open the work and press Retry.", job: job.id, step: i });
  for (const a of state.agents) { const n = now(a.id); if (n.state === "stuck") add({ key: `stuck ${a.id}`, level: "problem", title: `${a.name} seems stuck.`, detail: n.text, fix: "Wait a little, or restart the app and press Retry." }); }
  if (!emailReady) add({ key: "email", level: "notice", title: "Email is not set up.", detail: "Reports are saved here, but not sent to you.", fix: "Fill in SMTP_USER and SMTP_PASS in the .env file, then restart the app." });
  const before = new Set(found.keys()); found.clear(); for (const p of list) found.set(p.key, p);
  const fresh = list.filter((p) => p.level === "problem" && !told.has(p.key)); fresh.forEach((p) => told.add(p.key));
  for (const k of told) if (!found.has(k)) told.delete(k); // if it comes back, say it again
  if (fresh.length) say(assistant.id, fresh.length === 1 ? `Excuse me, I found a problem. ${sentence(fresh[0]!)}` : `Excuse me, I found ${fresh.length} problems. The first one: ${sentence(fresh[0]!)} All of them are on your laptop.`);
  else if ([...before].some((k) => !/^email/.test(k)) && ![...found.values()].some((p) => p.level === "problem")) say(assistant.id, "Good news. All problems are solved now.");
}
const sentence = (p: Problem) => `${p.title}${p.where ? ` It is in ${p.where.replace(/^.*\//, "").replace(":", ", line ")}.` : ""} ${p.fix.replace(/: ollama.*/, " from the terminal.")}`;
export const problems = () => [...found.values()].sort((a, b) => Number(a.level === "notice") - Number(b.level === "notice"));

const day = (at: string | Date) => new Date(at).toLocaleDateString("en-CA");
/** What each person did on one day, counted from the work record. Nothing here is written by the AI. */
export function dailyReport(date = day(new Date())) {
  const work = state.work.filter((w) => day(w.at) === date);
  const people = state.agents.map((a) => {
    const mine = work.filter((w) => w.agentId === a.id), n = (r: Work["result"]) => mine.filter((w) => w.result === r), did = n("done"), live = now(a.id);
    const titles = [...new Set(did.map((w) => w.title.replace(/, \d{4}-\d\d-\d\d$/, "")))], more = [n("approved").length && `You approved ${n("approved").length}`, n("sentBack").length && `you sent back ${n("sentBack").length}`, n("failed").length && `${n("failed").length} failed`].filter(Boolean).join(", ");
    const text = !mine.length && live.state === "free" ? "" : `${a.name} ${did.length ? `finished ${did.length} ${did.length === 1 ? "task" : "tasks"}: ${titles.slice(0, 3).join(", and ")}` : "finished nothing yet"}.${more ? ` ${more[0]!.toUpperCase()}${more.slice(1)}.` : ""}${live.state === "working" || live.state === "waiting" ? " There is still work in progress." : ""}`;
    return { id: a.id, name: a.name, room: a.room, finished: did.length, failed: n("failed").length, approved: n("approved").length, sentBack: n("sentBack").length, titles, text };
  });
  return { date, people, finished: work.filter((w) => w.result === "done").length, waiting: state.jobs.filter((j) => !isRunning(j.id) && j.steps.at(-1)?.status === "done").length, problems: problems().filter((p) => p.level === "problem").length };
}
/** She tells you the summary, one person at a time, so you can stop her at any moment. */
export function tellDay() {
  const r = dailyReport(), active = r.people.filter((p) => p.text), quiet = r.people.length - active.length;
  post({ room: "all", from: assistant.id, kind: "text", text: [`Today the team finished ${r.finished} ${r.finished === 1 ? "task" : "tasks"}.`, ...active.map((p) => p.text)].join("\n") });
  say(assistant.id, `Here is your summary for today. The team finished ${r.finished} ${r.finished === 1 ? "task" : "tasks"}.`, "talk");
  for (const p of active) say(assistant.id, p.text, "talk");
  say(assistant.id, `${active.length && quiet ? `The other ${quiet} had no work today. ` : active.length ? "" : "Nobody had work today. "}${r.waiting ? `${r.waiting} ${r.waiting === 1 ? "result waits" : "results wait"} for your review. ` : ""}${r.problems ? `There ${r.problems === 1 ? "is 1 problem" : `are ${r.problems} problems`} to look at.` : "Everything is working well."}`, "talk");
}
/** You talk to your assistant. Facts come from code. The AI model is only used for small talk. */
export async function askAssistant(text: string) {
  record({ who: "Manager", agentId: assistant.id, room: "talk", text });
  const list = problems().filter((p) => p.level === "problem"), who = state.agents.find((a) => new RegExp(`\\b${a.name}\\b`, "i").test(text));
  if (who) { const today = dailyReport().people.find((p) => p.id === who.id)!; return say(assistant.id, `${today.text || `${who.name} had no work today.`} Right now: ${now(who.id).text}`, "talk"); }
  if (/\b(bug|bugs|problems?|errors?|broken|breaking|wrong|issues?|working well|stuck|fix)\b/i.test(text)) return say(assistant.id, list.length ? `There ${list.length === 1 ? "is 1 problem" : `are ${list.length} problems`}. ${list.slice(0, 3).map(sentence).join(" ")} You can see everything on your laptop.` : "I checked the code, the AI model and all the work. I found no problems.", "talk");
  if (/\b(summary|report|today|everyone|team|update|what did|how is|how are|progress)\b/i.test(text)) return tellDay();
  const lines = conversations.filter((c) => c.agentId === assistant.id && c.room === "talk").slice(-6).map((c) => `${c.who}: ${c.text}`), r = dailyReport();
  try {
    const answer = await ask({ urgent: true, maxTokens: 160, system: `Your name is ${assistant.name}. You are the manager's personal assistant in an office of AI agents. ${manners} Speak in 1 or 2 short sentences, no lists. You can tell the daily summary, report problems in the project, and say what each person did. You cannot send messages, book things or open websites. Never claim you did something.`, user: `Facts: the team finished ${r.finished} tasks today, ${r.waiting} results wait for review, ${list.length} problems. Rooms: ${Object.values(rooms).join(", ")}.\n\n${lines.join("\n")}\n\nNow ${assistant.name} speaks.` });
    say(assistant.id, answer.replace(/[*_#`]/g, "").replace(new RegExp(`^${assistant.name}:\\s*`), ""), "talk");
  } catch { say(assistant.id, "I'm sorry, the AI model does not answer now. Ask me for the summary or the problems, those always work.", "talk"); }
}

/** At your chosen time, as soon as you are in the office. */
export function checkDay(here: boolean) {
  const time = new Date().toTimeString().slice(0, 5), today = day(new Date());
  if (!state.daily.enabled || !here || state.daily.lastRun === today || time < state.daily.time) return false;
  state.daily.lastRun = today; tellDay(); return true;
}
/** Is it break time now? */
export function onBreak() {
  const r = state.rest, now = new Date(); if ((r.until ?? 0) > now.getTime()) return true;
  if (!r.enabled || r.skip === day(now)) return false;
  const [h, m] = r.time.split(":").map(Number), start = new Date(now).setHours(h!, m!, 0, 0); return now.getTime() >= start && now.getTime() < start + r.minutes * 60_000;
}
let resting = onBreak();
/** Tell everyone when the break starts and ends. */
export function checkBreak() {
  const on = onBreak(); if (on === resting) return; resting = on;
  const text = on ? "It is break time. Please enjoy a coffee or a good book." : "The break is over. Thank you, everyone. Back to our desks, please.";
  did("all", on ? "break" : "work", on ? "The break started" : "The break ended"); say(assistant.id, text); post({ room: "all", from: assistant.id, kind: "text", text });
}
export function startWatching() {
  const model = () => void checkModel().then(look), files = () => void checkCode().catch((e) => crash(e, "server"));
  setTimeout(() => { model(); files(); }, 1500); setInterval(model, 60_000); setInterval(files, 15_000); setInterval(look, 10_000);
}
