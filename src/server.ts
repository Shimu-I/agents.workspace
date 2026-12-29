import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createJob, isBusy, isRunning, runJob } from "./engine.ts";
import { model, provider, warmUp } from "./llm.ts";
import { logWork, teamReport } from "./performance.ts";
import { emailReady, sendNote, sendReport } from "./report.ts";
import { appreciate, giveTurn, meeting, say, showSlide, speech, talk } from "./talk.ts";
import { MAX_AGENTS, conversations, record, filePath, hasFile, readFile, roles, save, state, writeFile, type Job, type Role } from "./store.ts";

const port = Number(process.env.PORT || 4310);
const hosts = [`localhost:${port}`, `127.0.0.1:${port}`];
const types: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".pdf": "application/pdf", ".md": "text/plain", ".txt": "text/plain" };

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
    await sendReport(JSON.parse(readFile(job.id, "report.json")), fs.readFileSync(filePath(job.id, "report.pdf")));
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

function startNews(daily: boolean) {
  const job = createJob({ kind: "news", title: `AI news, ${today()}`, daily });
  void start(job).then(() => { if (daily && emailReady && job.steps.every((s) => s.status === "done")) return email(job); });
  return job;
}

const actions: Record<string, (body: any) => unknown> = {
  "/api/agents"(b) {
    need(state.agents.length < MAX_AGENTS, `The office has room for ${MAX_AGENTS} agents.`);
    const name = text(b.name, 24);
    need(name, "Give the agent a name.");
    need(roles.includes(b.role), "Pick a role.");
    state.agents.push({ id: randomUUID().slice(0, 8), name, role: b.role as Role, specialty: text(b.specialty, 400), look: Math.min(4, Math.max(0, Number(b.look) | 0)) });
  },
  "/api/agents/remove"(b) {
    need(!isBusy(b.id), "This agent is working. Wait until they finish.");
    need(state.agents.length > 1, "Keep at least one agent.");
    state.agents = state.agents.filter((a) => a.id !== b.id);
  },
  "/api/jobs"(b) {
    if (b.kind === "news") return { id: startNews(false).id };
    need(["paper", "resume", "custom"].includes(b.kind), "Unknown job type.");
    const file = b.file as { name: string; data: string } | undefined;
    const instructions = text(b.instructions, 8000);
    const jobText = text(b.jobText, 40_000);
    const pasted = typeof b.pasted === "string" ? b.pasted.trim() : "";
    need(b.kind !== "custom" || instructions, "Write what the agent should do.");
    need(b.kind !== "resume" || jobText, "Paste the job description.");
    need(b.kind === "custom" || file || pasted, "Add a file or paste the text.");
    let content: Buffer | string = pasted, ext = "txt";
    if (file) {
      content = Buffer.from(file.data, "base64");
      ext = content.subarray(0, 5).toString() === "%PDF-" ? "pdf" : "txt";
      need(ext === "pdf" || /\.(txt|md)$/i.test(file.name), "Use a PDF, .txt or .md file.");
    } else if (b.from) {
      need(hasFile(b.from.job, b.from.output), "That teammate's file is missing.");
      content = readFile(b.from.job, b.from.output);
    }
    const fallback = { paper: "Paper", resume: "Resume review", custom: instructions.length > 70 ? `${instructions.slice(0, 70).replace(/\s+\S*$/, "")}...` : instructions }[b.kind as "paper"];
    const agent = b.kind === "custom" ? state.agents.find((a) => a.id === b.agentId) : undefined;
    const job = createJob({ kind: b.kind, title: b.kind === "custom" ? fallback : file?.name.slice(0, 80) || fallback, instructions }, agent?.id);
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
    if (b.action === "approve") { need(step.status === "done", "Nothing to approve yet."); step.status = "approved"; log("approved"); return; }
    if (b.action === "feedback") {
      need(!step.automatic, "This step is a direct copy, so it can't take feedback.");
      const comment = text(b.comment, 2000);
      need(comment, "Write your feedback first.");
      step.feedback.push(comment);
      log("sentBack");
    }
    if (b.action === "light") job.light = true;
    void start(job, b.step);
  },
  async "/api/email"(b) {
    const job = findJob(b.job);
    need(emailReady, "Email is not set up yet. Fill in the email lines in the .env file, then restart.");
    need(!isRunning(job.id) && hasFile(job.id, "report.pdf"), "The report isn't ready yet.");
    await email(job);
  },
  "/api/talk"(b) {
    const words = text(b.text, 1000);
    need(words, "Say or type something first.");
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
  "/api/slide"(b) {
    need(meeting.active, "There is no meeting now.");
    showSlide(text(b.title, 120), text(b.text, 700));
  },
  "/api/appreciate"(b) {
    const agent = state.agents.find((a) => a.id === b.agentId);
    if (!agent) throw new UserError("That agent is not here anymore.");
    logWork({ agentId: agent.id, title: "Your appreciation", task: "thanks: Well done", result: "appreciated" });
    appreciate(agent);
  },
  /** Keeps short answers such as "yes" in the history when the page handles them itself. */
  "/api/said"(b) {
    const words = text(b.text, 1000);
    if (words) record({ who: "Manager", agentId: state.agents.find((a) => a.id === b.agentId)?.id, room: "talk", text: words });
  },
  "/api/meeting"(b) {
    if (b.action === "start" && !meeting.active) {
      meeting.active = true; meeting.lines.length = 0;
      say(state.agents[0]!.id, "We are coming to the meeting room.", "meeting");
    } else if (b.action === "end" && meeting.active) {
      meeting.active = false;
      if (!meeting.lines.length) return;
      const planner = state.agents.find((a) => a.role === "planner") ?? state.agents[0]!;
      const job = createJob({ kind: "custom", title: `Meeting notes, ${today()}`, instructions: "Write short meeting notes from this conversation. Use these headings:\n## What we discussed\n## What we decided\n## Tasks (who does what)\n## Problems and limits\nOnly include what was really said." }, planner.id);
      writeFile(job.id, "input.txt", meeting.lines.join("\n"));
      void start(job);
      return { id: job.id };
    }
  },
  "/api/news"(b) {
    need(/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time), "Pick a valid time.");
    state.news = { ...state.news, enabled: Boolean(b.enabled), time: b.time };
  },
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
      const result = await action(await readBody(req));
      save();
      return send(200, result ?? {});
    }
    if (url.pathname === "/api/state") {
      lastSeen = Date.now();
      return send(200, { agents: state.agents.map((a) => ({ ...a, busy: isBusy(a.id) })), jobs: state.jobs.map((j) => ({ ...j, running: isRunning(j.id) })), news: state.news, maxAgents: MAX_AGENTS, ai: { provider, model }, emailReady, speech, meeting: meeting.active });
    }
    if (url.pathname === "/api/team") return send(200, teamReport());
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
    if (!(err instanceof UserError)) console.error(err);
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
warmUp();
setInterval(checkDaily, 30_000);
checkDaily();
