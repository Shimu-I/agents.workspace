import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { checkBreak, onBreak, askAssistant, checkDay, crash, dailyReport, problems, solved, startWatching, tellDay } from "./assistant.ts";
import { chatRooms, decided, fillChats, post, recent, roomUpdate, shareConcerns, write } from "./chat.ts";
import { activity, did } from "./activity.ts";
import { deliver, wantsFile } from "./deliver.ts";
import { library } from "./library.ts";
import { bookFile, openBook, putBook, readMore, shelves, tend, visits } from "./shelf.ts";
import { assistant, colors, leaderOf, levels, placeOf, rooms, teamOf, type Team } from "./teams.ts";
import { createJob, isBusy, isRunning, runJob } from "./engine.ts";
import { model, provider, warmUp } from "./llm.ts";
import { logWork, teamReport } from "./performance.ts";
import { emailReady, sendFiles, sendNote, sendReport } from "./report.ts";
import { endRound, inRound, pass, roundView } from "./round.ts";
import { appreciate, callIn, giveTurn, meeting, presentSlide, say, shakeHands, showSlide, speech, talk } from "./talk.ts";
import { MAX_AGENTS, core, conversations, nameFor, record, filePath, hasFile, readFile, roles, save, state, writeFile, type Job, type Role } from "./store.ts";

const port = Number(process.env.PORT || 4310);
const hosts = [`localhost:${port}`, `127.0.0.1:${port}`];
const types: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".pdf": "application/pdf", ".md": "text/plain", ".txt": "text/plain", ".csv": "text/csv" };

class UserError extends Error {}
const need = (ok: unknown, message: string): void => { if (!ok) throw new UserError(message); };
const text = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
const today = () => new Date().toLocaleDateString("en-CA");

function findJob(id: unknown): Job {
  const job = state.jobs.find((j) => j.id === id);
  if (!job) throw new UserError("That job no longer exists.");
  return job;
}

async function email(job: Job) {
  try {
    const read = (name: string) => fs.readFileSync(filePath(job.id, name));
    if (job.kind === "news") await sendReport(JSON.parse(readFile(job.id, "report.json")), read("report.pdf"));
    else {
      const names = job.kind === "document" ? ["input.pdf", "document.md", "sections.md", "report.pdf"] : ["papers.csv", "abstracts.csv", "report.pdf"];
      await sendFiles(job.title, `Hello,\n\n${job.title} is finished and approved. The files are attached.\n\nKind regards,\n${job.steps.at(-1)?.agentName ?? "Your team"}`, names.filter((n) => hasFile(job.id, n)).map((n) => ({ filename: n === "input.pdf" ? "original.pdf" : n, content: read(n) })));
    }
    job.email = `Emailed at ${new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
  } catch (err) {
    job.email = `Email failed: ${err instanceof Error ? err.message : err}`;
  }
  save();
}

/** When the page has been closed for a while, agents write an email instead of speaking. */
let lastSeen = Date.now();
async function start(job: Job, from = 0) {
  await runJob(job, from);
  if (!emailReady || Date.now() - lastSeen < 120_000) return;
  const failed = job.steps.find((s) => s.status === "failed");
  if (job.daily && !failed) return; // The daily report has its own email.
  const step = failed ?? job.steps.at(-1)!;
  const body = failed ? step.error! : `${job.title} is ready for your review.\n\n${readFile(job.id, step.output)}`;
  await sendNote(step.agentName ?? "Your team", failed ? `I need your help with ${job.title}` : `${job.title} is ready`, `Hello,\n\n${body}\n\nKind regards,\n${step.agentName ?? "Your team"}`)
    .catch((err) => { job.email = `Email failed: ${err.message}`; });
}

function startNews(daily: boolean, own?: Pick<Job, "topics" | "sites" | "days">) {
  const first = own?.topics?.split(/[,\n]/)[0]?.trim().slice(0, 50);
  const job = createJob({ kind: "news", title: `${!first ? "AI news" : own?.days === 7 ? `Weekly news: ${first}` : `News: ${first}`}, ${today()}`, daily, ...own });
  void start(job).then(() => { if (daily && emailReady && job.steps.every((s) => s.status === "done")) return email(job); });
  return job;
}

const greeted = new Map<string, { at: number; news: string }>();
const actions: Record<string, (body: any) => unknown> = {
  "/api/agents"(b) {
    need(core().length < MAX_AGENTS, `The office has room for ${MAX_AGENTS} agents.`);
    const name = text(b.name, 24);
    need(name, "Give the agent a name.");
    need(roles.includes(b.role), "Pick a role.");
    state.agents.push({ id: randomUUID().slice(0, 8), name, role: b.role as Role, specialty: text(b.specialty, 400), look: Math.min(4, Math.max(0, Number(b.look) | 0)) });
  },
  "/api/agents/remove"(b) {
    need(!isBusy(b.id), "This agent is working. Wait until they finish.");
    need(!state.agents.find((a) => a.id === b.id)?.room, "Department staff always stay in their room.");
    need(core().length > 1, "Keep at least one agent.");
    state.agents = state.agents.filter((a) => a.id !== b.id);
  },
  "/api/jobs"(b) {
    if (b.kind === "news") { const topics = text(b.topics, 300); return { id: startNews(false, topics ? { topics, sites: text(b.sites, 200), days: b.days === 7 ? 7 : 2 } : undefined).id }; }
    need(["paper", "resume", "custom", "document", "research"].includes(b.kind), "Unknown job type.");
    const file = b.file as { name: string; data: string } | undefined;
    const instructions = text(b.instructions, 8000);
    const jobText = text(b.jobText, 40_000);
    const pasted = typeof b.pasted === "string" ? b.pasted.trim() : "";
    need(b.kind !== "custom" || instructions, "Write what the agent should do.");
    need(b.kind !== "research" || instructions, "Write the topic first.");
    need(b.kind !== "resume" || jobText, "Paste the job description.");
    need(["custom", "research"].includes(b.kind) || file || pasted, "Add a file or paste the text.");
    let content: Buffer | string = pasted, ext = "txt";
    if (file) {
      content = Buffer.from(file.data, "base64");
      ext = content.subarray(0, 5).toString() === "%PDF-" ? "pdf" : "txt";
      need(ext === "pdf" || /\.(txt|md)$/i.test(file.name), "Use a PDF, .txt or .md file.");
    } else if (b.from) {
      need(hasFile(b.from.job, b.from.output), "That teammate's file is missing.");
      content = readFile(b.from.job, b.from.output);
    }
    // "Robert, please write a note" becomes "Write a note" in lists.
    const called = instructions.replace(new RegExp(`^\\s*(?:(?:${state.agents.map((a) => a.name.replace(/[^\p{L}\p{N} ]/gu, ".")).join("|")})\\b[\\s,:]*)?(?:(?:can|could|would) you\\s+)?(?:please\\s+)?`, "iu"), "") || instructions, short = (called[0]?.toUpperCase() + called.slice(1)).replace(/[.\s]+$/, "");
    const fallback = { document: "Document", research: `Papers about ${instructions.slice(0, 70)}`, paper: "Paper", resume: "Resume review", custom: short.length > 70 ? `${short.slice(0, 70).replace(/\s+\S*$/, "")}...` : short }[b.kind as "paper"];
    const agent = b.kind === "custom" ? state.agents.find((a) => a.id === b.agentId) : undefined;
    const job = createJob({ kind: b.kind, title: b.kind === "custom" || b.kind === "research" ? fallback : file?.name.slice(0, 80) || fallback, instructions }, agent?.id);
    if (content.length) writeFile(job.id, `input.${ext}`, content);
    if (jobText) writeFile(job.id, "job.txt", jobText);
    void start(job);
    return { id: job.id };
  },
  "/api/jobs/remove"(b) {
    const job = findJob(b.id);
    need(!isRunning(job.id), "This job is still running.");
    fs.rmSync(path.dirname(filePath(job.id, "x.x")), { recursive: true, force: true });
    state.jobs = state.jobs.filter((j) => j !== job);
  },
  "/api/steps"(b) {
    const job = findJob(b.job);
    const step = job.steps[b.step];
    if (!step) throw new UserError("Unknown step.");
    need(!isRunning(job.id), "Wait until this job finishes.");
    const log = (result: "approved" | "sentBack") => { if (step.agentId) logWork({ agentId: step.agentId, title: job.title, task: `${job.kind}: ${step.title}`, result }); };
    if (b.action === "approve") { need(step.status === "done", "Nothing to approve yet."); step.status = "approved"; log("approved"); decided(job, `I approved "${job.title}". Well done, ${step.agentName}.`); return; }
    if (b.action === "feedback") {
      need(!step.automatic, "This step is a direct copy, so it can't take feedback.");
      const comment = text(b.comment, 2000);
      need(comment, "Write your feedback first.");
      step.feedback.push(comment);
      log("sentBack"); decided(job, `${step.agentName}, please change "${job.title}": ${comment}`);
    }
    if (b.action === "light") job.light = true;
    void start(job, b.step);
  },
  async "/api/email"(b) {
    const job = findJob(b.job);
    need(emailReady, "Email is not set up yet. Fill in the email lines in the .env file, then restart.");
    need(!isRunning(job.id) && hasFile(job.id, "report.pdf"), "The report isn't ready yet.");
    need(job.kind === "news" || job.steps.at(-1)?.status === "approved", "Approve the report first, then I can send it.");
    await email(job);
  },
  /** Finished work goes to your laptop, and to your email. */
  async "/api/deliver"(b) { const job = findJob(b.job); const d = await deliver("all", "", job.id); return { text: d.text }; },
  "/api/inbox"() { for (const x of state.inbox) x.seen = true; },
  async "/api/talk"(b) {
    const words = text(b.text, 1000);
    if (wantsFile(words)) {
      const agent = state.agents.find((a) => a.id === b.agentId), room = meeting.active && !b.agentId ? "meeting" : "talk";
      record({ who: "Manager", agentId: b.agentId || undefined, room, text: words });
      const d = await deliver(agent ?? (b.agentId ? "all" : "office"), words); say(b.agentId || d.from, d.text, room); return {};
    }
    need(words, "Say or type something first.");
    if (b.agentId === assistant.id) return askAssistant(words).then(() => ({}));
    const agent = state.agents.find((a) => a.id === b.agentId);
    need(agent || meeting.active, "Walk up to someone first, or call a meeting.");
    return talk(words, agent);
  },
  /** Permission to speak in the meeting. */
  "/api/turn"(b) {
    need(meeting.active, "There is no meeting now.");
    const agent = state.agents.find((a) => a.id === b.agentId);
    if (!agent) throw new UserError("That agent is not here anymore.");
    return giveTurn(agent);
  },
  /** In the question round: go to the next person. */
  "/api/round"() { need(inRound(), "Nobody has a question now."); return pass(); },
  "/api/slide"(b) {
    need(meeting.active, "There is no meeting now.");
    const agent = state.agents.find((a) => a.id === b.agentId);
    if (agent) presentSlide(agent, text(b.title, 120), text(b.text, 700), Number(b.n) | 0, Number(b.total) | 0);
    else showSlide(text(b.title, 120), text(b.text, 700));
  },
  /** You write in a group chat. */
  "/api/chat"(b) {
    const words = text(b.text, 1000); need(words, "Write something first."); need(chatRooms[b.room], "Unknown chat.");
    return write(b.room, words);
  },
  /** You ask the common group if anything is on their mind. */
  "/api/concerns"() { return shareConcerns(3); },
  /** You answer a request in a chat: yes, or later. */
  "/api/chat/answer"(b) {
    const p = state.chat.find((x) => x.id === b.id); if (!p) throw new UserError("That message is gone.");
    p.answered = b.yes ? "yes" : "later"; if (!b.yes) return;
    if (p.kind === "offer" && p.offer) return actions["/api/jobs"]!({ ...p.offer });
    if (["talk", "help", "concern"].includes(p.kind)) { post({ room: p.room, from: p.from, kind: "text", text: "Thank you. I am on my way to the meeting room." }); return { meet: p.from }; }
  },
  /** You both sit in the meeting room, and they begin. */
  "/api/meet"(b) {
    const p = state.chat.find((x) => x.id === b.id), agent = state.agents.find((a) => a.id === p?.from), job = state.jobs.find((j) => j.id === p?.job), step = job?.steps[p?.step ?? -1];
    if (!agent) throw new UserError("That agent is not here anymore.");
    say(agent.id, `Thank you for your time. ${step?.status === "failed" ? `I could not finish ${job!.title}. ${step.error} What would you like me to do?` : job ? `It is about ${job.title}. Is it good for you now, or should I change something?` : p?.room === "me" && p.about ? `In our meeting I did not understand one thing. ${p.about}` : "What would you like to talk about?"}`, "talk");
  },
  /** You walk into a room, and its leader tells you how the work is going. The same news is not told again and again. */
  "/api/enter"(b) {
    const leader = leaderOf(state.agents, b.room as Team), before = greeted.get(b.room); if (!leader || meeting.active) return;
    const news = roomUpdate(b.room as Team); if (before && Date.now() - before.at < (before.news === news ? 15 : 1) * 60_000) return;
    greeted.set(b.room, { at: Date.now(), news }); const hour = new Date().getHours();
    say(leader.id, `${hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}, and welcome. ${news}`);
  },
  "/api/call"(b) {
    const agents = state.agents.filter((a) => Array.isArray(b.ids) && b.ids.includes(a.id));
    need(agents.length, "That agent is not here anymore.");
    callIn(agents, Boolean(b.on));
  },
  "/api/shake"(b) {
    if (b.agentId === assistant.id) return say(assistant.id, "It is my pleasure to help you.", "talk");
    const agent = state.agents.find((a) => a.id === b.agentId);
    if (!agent) throw new UserError("That agent is not here anymore.");
    shakeHands(agent);
  },
  "/api/appreciate"(b) {
    if (b.agentId === assistant.id) { record({ who: "Manager", agentId: assistant.id, room: "talk", text: "Well done! I appreciate your work." }); return say(assistant.id, "Thank you! I am always happy to help you.", "talk"); }
    const agent = state.agents.find((a) => a.id === b.agentId);
    if (!agent) throw new UserError("That agent is not here anymore.");
    logWork({ agentId: agent.id, title: "Your appreciation", task: "thanks: Well done", result: "appreciated" });
    appreciate(agent);
  },
  /** Keeps short answers such as "yes" in the history when the page handles them itself. */
  "/api/said"(b) {
    const words = text(b.text, 1000);
    if (words) record({ who: "Manager", agentId: b.agentId === assistant.id ? assistant.id : state.agents.find((a) => a.id === b.agentId)?.id, room: "talk", text: words });
  },
  "/api/meeting"(b) {
    if (b.action === "start" && !meeting.active) {
      const asked = Array.isArray(b.ids) && b.ids.length ? state.agents.filter((a) => b.ids.includes(a.id)) : core(); need(asked.length, "Choose at least one person.");
      meeting.active = true; meeting.lines.length = 0; meeting.ids = asked.map((a) => a.id);
      const teams = [...new Set(asked.map((a) => teamOf(a)))], whole = teams.filter((t) => state.agents.every((a) => teamOf(a) !== t || asked.includes(a))), who = asked.length === state.agents.length ? "everyone" : asked.length > 3 && whole.length === teams.length ? teams.map((t) => t === "office" ? "the team office" : `the ${rooms[t]} team`).join(" and ") : asked.map((a) => a.name).join(", ");
      did("me", "meeting", `Called a meeting with ${who}`);
      const first = asked.find((a) => placeOf(state.agents, a).leader) ?? asked[0]!; say(first.id, asked.length > 1 ? "We are coming to the meeting room." : "I am coming to the meeting room.", "meeting");
    } else if (b.action === "end" && meeting.active) {
      meeting.active = false; meeting.ids = []; endRound(); did("me", "meeting", "Ended the meeting");
      if (!meeting.lines.length) return;
      const planner = core().find((a) => a.role === "planner") ?? core()[0]!;
      const job = createJob({ kind: "custom", title: `Meeting notes, ${today()}`, instructions: "Write short meeting notes from this conversation. Use these headings:\n## What we discussed\n## What we decided\n## Tasks (who does what)\n## Problems and limits\nOnly include what was really said." }, planner.id);
      writeFile(job.id, "input.txt", meeting.lines.join("\n"));
      void start(job);
      return { id: job.id };
    }
  },
  "/api/news"(b) {
    need(/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time), "Pick a valid time.");
    state.news = { ...state.news, enabled: Boolean(b.enabled), time: b.time };
    if (b.weekly) { const topics = text(b.weekly.topics, 300); need(!b.weekly.enabled || topics, "Write the topics for the weekly newsletter."); state.news.weekly = { enabled: Boolean(b.weekly.enabled), day: Math.min(6, Math.max(0, Number(b.weekly.day) | 0)), topics, sites: text(b.weekly.sites, 200), lastRun: state.news.weekly?.lastRun ?? "" }; }
  },
  /** Your assistant: when she tells the summary, and the problems you solved. */
  /** Break time. Only you decide it. */
  "/api/break"(b) {
    if (b.now === true) { state.rest.until = Date.now() + state.rest.minutes * 60_000; delete state.rest.skip; }
    else if (b.now === false) { delete state.rest.until; state.rest.skip = new Date().toLocaleDateString("en-CA"); }
    else { need(/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time), "Pick a valid time."); const minutes = Math.min(120, Math.max(5, Number(b.minutes) | 0)); if (b.time !== state.rest.time || Boolean(b.enabled) !== state.rest.enabled) delete state.rest.skip; state.rest = { ...state.rest, enabled: Boolean(b.enabled), time: b.time, minutes }; }
    checkBreak();
  },
  "/api/daily"(b) {
    if (b.tell) return tellDay();
    need(/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time), "Pick a valid time.");
    state.daily = { enabled: Boolean(b.enabled), time: b.time, lastRun: b.time > new Date().toTimeString().slice(0, 5) ? "" : state.daily.lastRun };
  },
  /** Your own library: add a book or an idea, or ask Rose to read more. */
  "/api/books"(b) {
    if (b.idea) { const title = text(b.title, 100), idea = text(b.idea, 100_000); need(title && idea, "Write a title and your idea."); return { id: putBook(text(b.section, 20) || "ideas", `${title}.md`, Buffer.from(`# ${title}\n\n${idea}\n`)) }; }
    const name = text(b.file?.name, 200), data = Buffer.from(String(b.file?.data ?? ""), "base64");
    need(name && data.length, "Choose a file first."); need(/\.(pdf|md|txt|csv)$/i.test(name), "Use a PDF, .md, .txt or .csv file.");
    need(!/\.pdf$/i.test(name) || data.subarray(0, 5).toString() === "%PDF-", "This is not a real PDF file.");
    return { id: putBook(text(b.section, 20), name, data) };
  },
  "/api/read"(b) { readMore(text(b.id, 40), b.more ? "more" : "summary"); },
  "/api/solved"(b) { solved(text(b.key, 500)); },
  /** The page tells us about its own mistakes, so your assistant can show them. */
  "/api/crash"(b) { crash(text(b.message, 400) || "Unknown error", "page", b.file ? { file: text(b.file, 200), line: Number(b.line) | 0 } : undefined, Number(b.loaded) || undefined); },
};

async function readBody(req: http.IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    need(size < 45_000_000, "That file is too big (30 MB maximum).");
    chunks.push(c);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString() || "{}"); } catch { throw new UserError("Bad request."); }
}

/** What you did, in one short sentence for the activity page. It is read before the action. Your words are written at once, everything else only when it worked. */
function noteFor(url: string, b: any): [string, string, string?] | undefined {
  const job = state.jobs.find((j) => j.id === (b.job ?? b.id)), name = nameFor(b.agentId ?? b.id), post = state.chat.find((p) => p.id === b.id), short = (t: unknown) => { const s = String(t ?? "").trim(); return s.length > 90 ? `${s.slice(0, 90)}...` : s; };
  switch (url) {
    case "/api/jobs": return ["gave", `Gave new work: ${short(b.instructions || b.file?.name || b.topics || (b.kind === "news" ? "AI news" : b.kind))}`];
    case "/api/jobs/remove": return job && ["removed", `Deleted the work ${job.title}`];
    case "/api/steps": return job && [{ approve: "approved", feedback: "sentBack" }[b.action as string] ?? "retry", { approve: `Approved ${job.title}`, feedback: `Sent back ${job.title}: ${short(b.comment)}`, retry: `Asked to try ${job.title} again`, light: `Asked for a lighter version of ${job.title}` }[b.action as string] ?? `Changed ${job.title}`, job.id];
    case "/api/agents": return ["people", `Added ${short(b.name)} to the team office`];
    case "/api/agents/remove": return ["people", `Removed ${name} from the team office`];
    case "/api/talk": return ["talked", `${b.agentId ? `Said to ${name}` : "Said in the meeting"}: ${short(b.text)}`];
    case "/api/chat": return ["wrote", `Wrote in ${chatRooms[b.room] ?? "a chat"}: ${short(b.text)}`];
    case "/api/chat/answer": return b.yes && post ? ["talked", post.kind === "offer" ? `Said yes to work from ${nameFor(post.from)}` : `Accepted a talk with ${nameFor(post.from)}`] : undefined;
    case "/api/shake": return ["shook", `Shook hands with ${name}`];
    case "/api/appreciate": return ["appreciated", `Said well done to ${name}`];
    case "/api/books": return ["book", `Put a book in the library: ${short(b.title || b.name)}`];
    case "/api/news": case "/api/daily": return ["schedule", b.tell ? "Asked for the day summary" : "Changed the schedule"];
    case "/api/break": return ["break", b.now === true ? "Started a break" : b.now === false ? "Ended the break" : "Changed the break time"];
  }
}

http.createServer(async (req, res) => {
  const send = (code: number, body: unknown) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  try {
    // Only this computer's own page may talk to the app, not other websites open in the browser.
    if (!hosts.includes(req.headers.host ?? "")) return send(403, { error: "Not allowed" });
    const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
    if (req.method === "POST") {
      if (req.headers.origin !== url.origin || !req.headers["content-type"]?.startsWith("application/json")) return send(403, { error: "Not allowed" });
      const action = Object.hasOwn(actions, url.pathname) ? actions[url.pathname] : undefined;
      if (!action) return send(404, { error: "Not found" });
      const body = await readBody(req), known = noteFor(url.pathname, body), first = ["/api/talk", "/api/chat"].includes(url.pathname);
      if (known && first) did("me", ...known); // your words come before their answer
      const result = await action(body);
      if (known && !first) did("me", ...known);
      save();
      return send(200, result ?? {});
    }
    if (url.pathname === "/api/state") {
      lastSeen = Date.now();
      return send(200, { agents: state.agents.map((a) => ({ ...a, ...placeOf(state.agents, a), busy: isBusy(a.id) })), chat: recent(), inbox: state.inbox.filter((x) => state.jobs.some((j) => j.id === x.job)), chatRooms, colors, levels, jobs: state.jobs.map((j) => ({ ...j, running: isRunning(j.id) })), news: state.news, daily: state.daily, rest: state.rest, onBreak: onBreak(), meetingIds: meeting.ids, round: roundView(), rooms, assistant: { ...assistant, screen: { problems: problems().filter((p) => p.level === "problem").length } }, problems: problems(), shelf: shelves(), visits: Object.fromEntries(Object.entries(visits).filter(([, v]) => Date.now() - v.at < 45_000)), maxAgents: MAX_AGENTS, ai: { provider, model }, emailReady, speech, meeting: meeting.active });
    }
    if (url.pathname === "/api/team") return send(200, { ...teamReport(), today: dailyReport() });
    if (url.pathname === "/api/library") return send(200, library((url.searchParams.get("q") ?? "").slice(0, 100)));
    if (url.pathname === "/api/book") { const book = openBook(url.searchParams.get("id") ?? ""); return send(book ? 200 : 404, book ?? { error: "This book is not in the library anymore." }); }
    if (url.pathname === "/api/bookfile") {
      const f = bookFile(url.searchParams.get("id") ?? ""); if (!f || !fs.existsSync(f)) return send(404, { error: "Not found" });
      res.writeHead(200, { "content-type": /\.pdf$/i.test(f) ? "application/pdf" : "text/plain; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
      return void fs.createReadStream(f).pipe(res);
    }
    if (url.pathname === "/api/activity") return send(200, activity());
    if (url.pathname === "/api/history") return send(200, conversations.slice(-1000));
    if (url.pathname.startsWith("/vendor/")) {
      const root = path.resolve("node_modules/three");
      const lib = path.resolve(root, url.pathname.slice(8));
      if (!lib.startsWith(root + path.sep) || !lib.endsWith(".js") || !fs.existsSync(lib)) return send(404, { error: "Not found" });
      res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "max-age=86400" });
      return void fs.createReadStream(lib).pipe(res);
    }
    const file = url.pathname === "/api/file"
      ? filePath(url.searchParams.get("job") ?? "", url.searchParams.get("name") ?? "")
      : path.join(path.resolve("public"), path.basename(url.pathname) || "index.html");
    if (!fs.existsSync(file)) return send(404, { error: "Not found" });
    res.writeHead(200, { "content-type": `${types[path.extname(file)] ?? "application/octet-stream"}; charset=utf-8`, "cache-control": "no-store", "x-content-type-options": "nosniff" });
    fs.createReadStream(file).pipe(res);
  } catch (err) {
    if (!(err instanceof UserError)) { console.error(err); crash(err, "server"); }
    send(err instanceof UserError ? 400 : 500, { error: err instanceof Error ? err.message : "Something went wrong" });
  }
}).listen(port, "127.0.0.1", () => console.log(`Office open at http://localhost:${port} (AI: ${provider}, ${model})`));

// Daily report: runs once a day at the chosen time, or as soon as the app opens after it.
function checkDaily() {
  const now = new Date().toTimeString().slice(0, 5);
  if (!state.news.enabled || state.news.lastRun === today() || now < state.news.time) return;
  state.news.lastRun = today();
  startNews(true);
}
/** The weekly newsletter, on your chosen day at the same time as the daily news. */
function checkWeekly() {
  const w = state.news.weekly;
  if (!w?.enabled || new Date().getDay() !== w.day || w.lastRun === today() || new Date().toTimeString().slice(0, 5) < state.news.time) return;
  w.lastRun = today(); startNews(true, { topics: w.topics, sites: w.sites, days: 7 });
}
// A mistake in one place must not close the whole office. Your assistant reports it instead.
process.on("uncaughtException", (e: NodeJS.ErrnoException) => { console.error(e); if (e.code === "EADDRINUSE") process.exit(1); crash(e, "server"); });
process.on("unhandledRejection", (e) => { console.error(e); crash(e, "server"); });
startWatching();
fillChats(); setInterval(checkBreak, 5000);
// While you are in the office and nobody works, someone may share a concern in the common group.
setInterval(() => { if (Date.now() - lastSeen < 60_000 && !meeting.active && !state.agents.some((a) => isBusy(a.id))) void shareConcerns().catch(() => {}); }, 25 * 60_000);
setInterval(() => { if (checkDay(Date.now() - lastSeen < 6000)) save(); }, 5000);
warmUp();
const look = () => void tend().catch((e) => crash(e, "server"));
setTimeout(look, 4000); setInterval(look, 15_000);
setInterval(checkWeekly, 30_000);
setInterval(checkDaily, 30_000);
checkDaily();
