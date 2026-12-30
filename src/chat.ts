import { now } from "./performance.ts";
import { books } from "./shelf.ts";
import { did } from "./activity.ts";
import { deliver, wantsFile } from "./deliver.ts";
import { emailReady } from "./report.ts";
import { save, state, type Agent, type Job, type Post } from "./store.ts";
import { reply, limits, workRequest } from "./talk.ts";
import { assistant, leaderOf, placeOf, rooms, teamOf, type Team } from "./teams.ts";

/** One group chat for everyone, and one for each room. */
export const chatRooms: Record<string, string> = { all: "Everyone", me: "Personal", office: "Team office", ...rooms };
const KEEP = 600;

/** Write a message in a group chat. */
export function post(message: Omit<Post, "id" | "at"> & { at?: string }) {
  const p: Post = { id: (state.chat.at(-1)?.id ?? 0) + 1, at: new Date().toISOString(), ...message };
  state.chat.push(p); if (state.chat.length > KEEP) state.chat.splice(0, state.chat.length - KEEP);
  return p;
}
/** The newest messages of every room. */
export const recent = () => Object.keys(chatRooms).flatMap((r) => state.chat.filter((p) => p.room === r).slice(-40));
const teamOfJob = (job: Job): Team => { const a = state.agents.find((x) => x.id === job.steps.find((s) => s.agentId)?.agentId); return a ? teamOf(a) : "office"; };
const members = (team: Team) => state.agents.filter((a) => teamOf(a) === team);
const list = (names: string[]) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
const count = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

// ---- What the work itself writes in the chat. All of it comes from code, so it is always true. ----
/** The leader tells the room about new work, and who does which part. */
export function announce(job: Job, first: Agent) {
  const team = teamOf(first), leader = leaderOf(state.agents, team) ?? first, parts = job.steps.map((s) => ({ s, a: state.agents.find((x) => x.id === s.agentId) }));
  const shared = parts.length > 1 && parts.every((p) => p.a);
  post({ room: team, from: leader.id, kind: "assigned", job: job.id, text: `We have new work: "${job.title}". ${shared ? `${parts.map((p) => `${p.a!.name}: ${p.s.title.toLowerCase()}`).join(". ")}.` : `${first.name} will do it.`}` });
}
export const handOver = (job: Job, from: string, to: Agent, title: string, next: string) =>
  post({ room: teamOf(to), from, kind: "text", job: job.id, text: `I finished my part: ${title.toLowerCase()}. ${to.name}, you can start with yours: ${next.toLowerCase()}.` });
export function finished(job: Job, agentId: string, changed: boolean) {
  const room = teamOfJob(job), step = job.steps.length - 1;
  post({ room, from: agentId, kind: "done", job: job.id, step, text: `"${job.title}" is finished. Please review it when you have time.` });
  if (changed) post({ room, from: agentId, kind: "talk", job: job.id, step, text: `I changed "${job.title}" after your feedback. May I talk to you about it?` });
}
export const needHelp = (job: Job, agentId: string, step: number, error: string) =>
  post({ room: teamOfJob(job), from: agentId, kind: "help", job: job.id, step, text: `I could not finish "${job.title}". ${error} May I talk to you about it?` });
/** Your decisions appear in the chat too, so the whole room knows them. */
export const decided = (job: Job, text: string) => post({ room: teamOfJob(job), from: "me", kind: "text", job: job.id, text });

/** How the work in one room is going, in a few short sentences. */
export function roomUpdate(team: Team) {
  const people = members(team), ids = new Set(people.map((a) => a.id)), jobs = state.jobs.filter((j) => j.steps.some((s) => ids.has(s.agentId ?? "")));
  const live = people.filter((a) => ["working", "waiting", "slow", "stuck"].includes(now(a.id).state));
  const ready = jobs.filter((j) => j.steps.at(-1)?.status === "done"), stopped = jobs.filter((j) => j.steps.some((s) => s.status === "failed"));
  const today = new Date().toDateString(), did = state.work.filter((w) => ids.has(w.agentId) && w.result === "done" && new Date(w.at).toDateString() === today).length;
  const lines = live.map((a) => { const s = state.jobs.flatMap((j) => j.steps.map((step) => ({ step, j }))).find((x) => x.step.agentId === a.id && x.step.status === "working"); return s ? `${a.name} is working on "${s.j.title}".` : `${a.name} is working.`; });
  if (stopped.length) lines.push(`${count(stopped.length, "task needs", "tasks need")} your help.`);
  if (ready.length) lines.push(`${count(ready.length, "result waits", "results wait")} for your review.`);
  if (!live.length && !ready.length && !stopped.length) lines.push(team === "library" ? "All your books are in order." : "We have no open work, so you can give us something new.");
  if (did) lines.push(`We finished ${count(did, "part", "parts")} today.`);
  return lines.join(" ");
}

// ---- You write in a chat ----
const asksStatus = /\b(status|progress|update|finish(ed)?|done|ready|how far|working on|going|doing|busy|free|what happened|report)\b/i;
const asksToMeet = /\b(can|could|may|shall|let'?s|want to|like to)\b.{0,12}\b(talk|speak|meet)\b|\b(come|let'?s)\b.*\b(talk|meet|meeting)\b/i;
/** What worries someone, or what they need. Each one is true: it comes from the real work. */
function concernsOf(a: Agent): { about: string; text: string }[] {
  const out: { about: string; text: string }[] = [], own = state.jobs.filter((j) => j.steps.some((s) => s.agentId === a.id)), last = own.filter((j) => j.steps.at(-1)?.agentId === a.id), today = new Date().toDateString();
  const waits = last.filter((j) => j.steps.at(-1)?.status === "done"), old = waits.find((j) => Date.now() - Date.parse(j.steps.at(-1)?.doneAt ?? j.createdAt) > 3_600_000), work = state.work.filter((w) => w.agentId === a.id), done = work.filter((w) => w.result === "done" && new Date(w.at).toDateString() === today).length;
  if (old) out.push({ about: `wait ${old.id}`, text: `"${old.title}" still waits for a review. I would like to know if it is good enough, so I can do the next one better.` });
  const bad = own.find((j) => j.steps.some((s) => s.agentId === a.id && s.status === "failed")); if (bad) out.push({ about: `stuck ${bad.id}`, text: `I am a little worried about "${bad.title}". I could not finish it, and I would like to try again.` });
  if (work.slice(-6).filter((w) => w.result === "sentBack").length > 1) out.push({ about: "sentBack", text: "Some of my work came back to me lately. An example of what you like would help me a lot." });
  if (done >= 4 && !state.rest.enabled) out.push({ about: "break", text: `I finished ${done} parts today. A short break for everyone would be nice.` });
  if (a.id === "l1") { const n = books().filter((b) => !b.job).length; if (n < 5) out.push({ about: `books ${n}`, text: `Our library has only ${n} of your own ${n === 1 ? "book" : "books"}. With more books, the whole team can learn more about your ideas.` }); }
  if (a.id === "n3" && !emailReady) out.push({ about: "email", text: "I can make the newsletter, but I can't send it to you by email yet. The email settings are empty." });
  if (a.id === "d1") out.push({ about: "scans", text: "Scanned PDFs are hard for me, because they have no real text. Files with normal text work much better." });
  if (a.id === "r2") out.push({ about: "abstracts", text: "For many papers I can only read the abstract. If you have the full paper, please put it in our library." });
  if (a.id === "n2") out.push({ about: "blocked", text: "Many news websites do not let me read the full page. I say so in the report, but I would like to check more." });
  if (!work.length || !work.some((w) => new Date(w.at).toDateString() === today)) out.push({ about: "free", text: "I have had no work today. I am happy to help someone, or to take a new task." });
  return out;
}
/** In the common group, people say freely what is on their mind, and a colleague answers. */
export async function shareConcerns(most = 1) {
  const said = (from: string, about: string) => state.chat.some((p) => p.from === from && p.about === about && Date.now() - Date.parse(p.at) < 20 * 3_600_000);
  const list = state.agents.map((a) => ({ a, c: concernsOf(a).find((c) => !said(a.id, c.about)) })).filter((x) => x.c), start = Math.floor(Math.random() * list.length), pick = [...list.slice(start), ...list.slice(0, start)].filter((x, i, all) => all.findIndex((y) => y.c!.about.split(" ")[0] === x.c!.about.split(" ")[0]) === i).slice(0, most);
  if (!pick.length) { if (most > 1) post({ room: "all", from: assistant.id, kind: "text", text: "I asked everyone. Nobody has a new concern at the moment." }); return; }
  for (const { a, c } of pick) {
    post({ room: "all", from: a.id, kind: "concern", about: c!.about, text: c!.text }); did(a.id, "concern", `Shared a concern: ${c!.text}`);
    const mates = state.agents.filter((x) => x.id !== a.id), mate = mates.find((x) => teamOf(x) === teamOf(a) && placeOf(state.agents, x).leader) ?? mates[Math.floor(Math.random() * mates.length)]!;
    try { const text = await reply(mate, [`${a.name}: ${c!.text}`, `Manager: ${mate.name}, please answer your colleague ${a.name} in one kind and helpful sentence. Speak to ${a.name}, not to me. Do not promise anything.`]); if (text) post({ room: "all", from: mate.id, kind: "text", text }); } catch { /* the AI is busy: the concern still stands */ }
    save();
  }
}
const asksFeeling = /\b(feel|feeling|concerns?|worr(y|ied|ies)|on your mind|how are (you|things|we)|need anything|happy|wish|complain|opinions?)\b/i;

/** The person you name answers. Otherwise the leader of the room does. */
export async function write(room: string, text: string) {
  const before = state.chat.filter((p) => p.room === room).slice(-5);
  post({ room, from: "me", kind: "text", text });
  const crowd = room === "all" || room === "me" ? state.agents : members(room as Team), named = crowd.filter((a) => new RegExp(`\\b${a.name.replace(/[^\p{L}\p{N} ]/gu, ".")}\\b`, "iu").test(text));
  // A personal message goes to the person you name, or to the one who wrote last.
  if (room === "me" && !named.length) { const last = state.agents.find((a) => a.id === before.findLast((p) => p.from !== "me")?.from); if (!last) return void post({ room, from: assistant.id, kind: "text", text: "Please write a name, so I know who your message is for." }); named.push(last); }
  if (wantsFile(text)) { const d = await deliver(named[0] ?? (room as Team | "all"), text); post({ room, from: d.from, kind: "text", text: d.text }); return; }
  if (room === "all" && !named.length) {
    if (asksFeeling.test(text)) return void await shareConcerns(3);
    if (!asksStatus.test(text) && !workRequest(text)) { // a free talk: a few people answer, and they read each other
      const start = Math.floor(Math.random() * 5), leaders = (["office", ...Object.keys(rooms)] as Team[]).map((t) => leaderOf(state.agents, t)).filter((a): a is Agent => Boolean(a)), some = [...leaders.slice(start), ...leaders.slice(0, start)].slice(0, 2), lines = [`Manager: ${text}`];
      for (const a of some) { try { const t = await reply(a, lines); if (t) { lines.push(`${a.name}: ${t}`); post({ room, from: a.id, kind: "text", text: t }); save(); } } catch { /* the next person may answer */ } }
      if (lines.length > 1) return;
    }
    const teams = (["office", ...Object.keys(rooms)] as Team[]).map((t) => `${chatRooms[t]}: ${roomUpdate(t)}`);
    return void post({ room, from: assistant.id, kind: "text", text: asksStatus.test(text) ? teams.join("\n") : "Everyone has read your message. Write a name if you want an answer from one person, or ask me how the work is going." });
  }
  const who = named.length ? named.slice(0, 3) : [leaderOf(state.agents, room as Team)!];
  for (const a of who) {
    const about = { room, from: a.id };
    if (asksToMeet.test(text)) { post({ ...about, kind: "talk", text: "Of course. Shall we go to the meeting room?" }); continue; }
    const limit = limits.find(([pattern]) => pattern.test(text))?.[1]; if (limit) { post({ ...about, kind: "text", text: limit }); continue; }
    const work = workRequest(text);
    if (work) { post({ ...about, kind: work.kind ? "offer" : "text", text: work.say, offer: work.kind && { kind: work.kind, agentId: a.room ? undefined : a.id, instructions: text } }); continue; }
    if (asksStatus.test(text)) { post({ ...about, kind: "text", text: named.length ? statusOf(a) : roomUpdate(teamOf(a)) }); continue; }
    const lines = [...before, { from: "me", text: `${a.name}, please answer this: ${text}` }].map((p) => `${p.from === "me" ? "Manager" : state.agents.find((x) => x.id === p.from)?.name ?? assistant.name}: ${p.text}`);
    try { post({ ...about, kind: "text", text: await reply(a, lines) || "I'm sorry, I did not understand that. Could you write it in another way?" }); }
    catch { post({ ...about, kind: "text", text: "I'm sorry, I can't answer now, because the AI model is not responding." }); }
    save();
  }
}
const statusOf = (a: Agent) => { const n = now(a.id), own = state.jobs.flatMap((j) => j.steps.filter((s) => s.agentId === a.id && s.status === "done").map(() => j.title)); return n.state === "free" ? (own.length ? `I have no work now. ${list([...new Set(own)].slice(0, 3).map((t) => `"${t}"`))} ${own.length === 1 ? "waits" : "wait"} for your review.` : "I have no work now. I would be happy to get a new task.") : `I am on it. ${n.text}`; };

/** Before there were chats, finished work was shown in a bar. Put the open work in the chats once. */
export function fillChats() {
  if (state.chat.length) return;
  for (const job of [...state.jobs].reverse()) {
    const last = job.steps.length - 1, bad = job.steps.findIndex((s) => s.status === "failed"), i = bad < 0 ? last : bad, step = job.steps[i]!; if (!step.agentId || !state.agents.some((a) => a.id === step.agentId)) continue;
    const at = step.doneAt ?? job.createdAt, room = teamOfJob(job);
    if (bad >= 0) post({ at, room, from: step.agentId, kind: "help", job: job.id, step: i, text: `I could not finish "${job.title}". ${step.error ?? ""} May I talk to you about it?` });
    else if (["done", "approved"].includes(step.status)) post({ at, room, from: step.agentId, kind: "done", job: job.id, step: i, text: `"${job.title}" is finished. Please review it when you have time.` });
  }
}
