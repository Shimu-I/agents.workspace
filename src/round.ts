import { did } from "./activity.ts";
import { post } from "./chat.ts";
import { ask } from "./llm.ts";
import { save, state, type Agent } from "./store.ts";
import { guests, meeting, say } from "./talk.ts";
import { placeOf } from "./teams.ts";

/**
 * The question round. You explain a plan in a meeting, and every person checks it for their own work.
 * They ask one after another. Who is still not sure afterwards writes you a personal message.
 */
interface Seat { agent: Agent; state: "thinking" | "ready" | "asking" | "clear" | "doubt"; question: string; part: string; tries: number }
interface Round { plan: string; seats: Seat[]; asking?: Seat; stop: AbortController }
let round: Round | undefined;
/** What was unclear, and in which plan. It helps the talk afterwards. */
export const doubts = new Map<string, string>();
export const roundView = () => round && { asking: round.asking?.agent.id, list: round.seats.map((s) => ({ id: s.agent.id, state: s.state })) };

const anyQuestions = /\b(any|have|has|got)\b.*\b(questions?|doubts?)\b|\b(is|was) (it|that|this|everything|all) clear\b|\bdo you (all )?understand\b/i;
const skip = /^(next( person| one)?|skip( it| this)?|later|not now|we (will|can) talk (about (it|this|that) )?later|let'?s move on|move on)\b[.!]?$/i;
const smallTalk = /^(hi|hello|hey|good (morning|afternoon|evening)|thanks?|thank you|welcome|great|ok(ay)?|well done)\b/i;
const words = (s: string) => new Set(s.toLowerCase().match(/\p{L}{4,}/gu) ?? []);
const alike = (a: string, b: string) => { const x = words(a), y = words(b); let n = 0; for (const w of x) if (y.has(w)) n++; return n / Math.max(1, Math.min(x.size, y.size)) > 0.6; };
const oneLine = (s: unknown, max: number) => String(s ?? "").replace(/[*_#`"]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const who = (a: Agent) => `Your name is ${a.name}. You are ${a.title ?? `the ${a.role}`} in an office team. ${a.specialty}`;

/** Did you explain something, or ask for questions? A question to the team is not a plan. */
export function isPlan(text: string) {
  if (anyQuestions.test(text)) return meeting.lines.some((l) => l.startsWith("Manager: ") && l.length > 40 && !l.endsWith(text));
  const t = text.trim(); return !t.endsWith("?") && t.split(/\s+/).length >= 7 && !(smallTalk.test(t) && t.split(/\s+/).length < 12);
}
export const inRound = () => Boolean(round && round.seats.some((s) => ["thinking", "ready", "asking"].includes(s.state)));

export async function startRound() {
  round?.stop.abort();
  const mine: Round = round = { plan: meeting.lines.filter((l) => l.startsWith("Manager: ")).map((l) => l.slice(9)).slice(-6).join("\n").slice(-2500), seats: guests().map((agent) => ({ agent, state: "thinking", question: "", part: "", tries: 0 })), stop: new AbortController() };
  void think(mine);
  await next(mine);
}
/** Everyone reads the plan, one after another, because one AI model can only think for one person at a time. */
async function think(r: Round) {
  for (const s of r.seats) {
    if (r.stop.signal.aborted) return;
    try {
      const asked = r.seats.map((x) => x.question).filter(Boolean);
      const out = JSON.parse(await ask({ urgent: true, signal: r.stop.signal, maxTokens: 120, schema: { type: "object", properties: { question: { type: "string" }, clear: { type: "boolean" }, my_part: { type: "string" } }, required: ["question", "clear", "my_part"] },
        system: `${who(s.agent)}\nYour manager explains a plan in a meeting. Think about YOUR part of this plan. Is something missing that you need for your own work: who does it, by when, how long, for which reader, from which source, in what form?\nIf yes, write one short, polite question, at most 18 words, that starts with a question word or "Should". If the plan already says it, or the plan has nothing to do with your work, set clear to true and leave the question empty. Never ask what someone already asked. In my_part, say in one short sentence, starting with "I will", what you do for this plan.`,
        user: `<plan>\n${r.plan}\n</plan>\n\nAlready asked:\n${asked.map((q) => `- ${q}`).join("\n") || "- nothing"}` })) as { question?: string; clear?: boolean; my_part?: string }; s.part = oneLine(out.my_part, 160);
      const q = oneLine(out.question, 200); s.question = out.clear || q.length < 8 || asked.some((x) => alike(x, q)) ? "" : q.endsWith("?") ? q : `${q.replace(/[.!]$/, "")}?`;
    } catch { if (r.stop.signal.aborted) return; s.question = ""; }
    // In a small meeting everyone speaks: a question, or what they will do. In a big one, a green mark is enough.
    if (s.state === "thinking") s.state = s.question || (r.seats.length <= 6 && /^I will/i.test(s.part)) ? "ready" : "clear";
  }
}
/** The next person with a question speaks. When nobody is left, the leader closes the round. */
async function next(r: Round) {
  r.asking = undefined;
  while (!r.stop.signal.aborted) {
    const s = r.seats.find((x) => x.state === "ready") ?? r.seats.find((x) => x.state === "thinking");
    if (!s) break;
    if (s.state === "thinking") { await new Promise((ok) => setTimeout(ok, 150)); continue; }
    if (!s.question) { s.state = "clear"; speak(s, `This is clear for me. ${s.part}`); continue; }
    s.state = "asking"; r.asking = s; speak(s, s.question); return;
  }
  if (r.stop.signal.aborted) return;
  const open = r.seats.filter((s) => s.state === "doubt").length, first = r.seats.map((s) => s.agent).find((a) => placeOf(state.agents, a).leader) ?? r.seats[0]?.agent; if (!first) return;
  const text = open ? `Thank you. Most of it is clear now. ${open === 1 ? "One of us" : `${open} of us`} will write to you after the meeting.` : r.seats.some((s) => s.question) ? "Thank you for your answers. The plan is clear for all of us now." : "Thank you. The plan is clear for all of us.";
  meeting.lines.push(`${first.name}: ${text}`); say(first.id, text, "meeting");
}
function speak(s: Seat, text: string) { meeting.lines.push(`${s.agent.name}: ${text}`); say(s.agent.id, text, "meeting"); }

/** Your next words in the round: an answer to the person who asked, more of the plan, or "next". */
export async function inTheRound(text: string) {
  const r = round!, s = r.asking;
  if (!s) { r.plan += `\n${text}`; return; } // they are still thinking, so this belongs to the plan
  if (skip.test(text.trim())) return pass();
  let clear = !/^(i (do not|don'?t) know|not sure|no idea|maybe|i am not sure)\b/i.test(text.trim()), reply = "";
  if (clear) try {
    const out = JSON.parse(await ask({ urgent: true, signal: r.stop.signal, maxTokens: 90, schema: { type: "object", properties: { answered: { type: "boolean" }, reply: { type: "string" } }, required: ["answered", "reply"] },
      system: `${who(s.agent)}\nYou asked your manager a question in a meeting. Check the answer. Set answered to true when it gives you what you asked for. Then reply in one short, polite sentence that says what you will do now. When the answer does not say it, set answered to false and ask again in other words, in one short question.`,
      user: `Plan: ${r.plan.slice(-1200)}\n\nYour question: ${s.question}\n\nThe manager answers: ${text}` })) as { answered?: boolean; reply?: string };
    clear = out.answered !== false; reply = oneLine(out.reply, 240);
  } catch { if (r.stop.signal.aborted) return; }
  if (r.asking !== s) return; // you moved on already
  r.plan += `\n${text}`;
  if (clear) { s.state = "clear"; speak(s, reply && !reply.endsWith("?") ? reply : "Thank you. Now it is clear for me."); return next(r); }
  if (s.tries++ === 0 && reply.endsWith("?")) return speak(s, reply);
  return pass("Thank you. I am still not sure about this. I will write to you after the meeting.");
}
/** Go to the next person. This one still has a question, and writes to you later. */
export async function pass(line = "Of course. I will write to you after the meeting.") {
  const r = round, s = r?.asking; if (!r || !s) return;
  s.state = "doubt"; speak(s, line); await next(r);
}

/** After the meeting: everyone walks back, and the people with an open question write to you. */
export function endRound(walk = 14_000) {
  const r = round; round = undefined; if (!r) return;
  r.stop.abort();
  const open = r.seats.filter((s) => s.question && ["doubt", "asking", "ready"].includes(s.state));
  open.forEach((s, i) => setTimeout(() => {
    doubts.set(s.agent.id, r.plan.slice(-1500));
    post({ room: "me", from: s.agent.id, kind: "talk", about: s.question, text: `I did not fully understand one thing in our meeting: "${s.question}" May I talk to you about it?` });
    did(s.agent.id, "concern", `Wrote to you about an open question: ${s.question}`); save();
  }, walk + i * 1500));
}
