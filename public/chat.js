// The group chats, and the window that tells who someone is.
import { icon } from "./icons.js";
import { ago, esc } from "./views.js";

const pics = { all: "people", me: "chat", office: "desk", document: "file", research: "search", news: "globe", library: "book" };

/** Messages that still need you: finished work, a problem, a request to talk, or an offer to start. */
export function isOpen(p, state) {
  if (p.answered || p.from === "me") return false;
  const job = state.jobs.find((j) => j.id === p.job), step = job?.steps[p.step];
  if (p.kind === "offer") return true;
  if (p.kind === "talk") return !p.job || step?.status === "done"; // after you approve the work, there is nothing left to discuss
  return Boolean(step && !job.running) && (p.kind === "done" ? step.status === "done" : p.kind === "help" && step.status === "failed")
    && !state.chat.some((q) => q.id > p.id && q.job === p.job && q.kind === p.kind); // only the newest message about the same work
}
export const openPosts = (state) => state.chat.filter((p) => isOpen(p, state));

/** The whole chat window: rooms on the left, messages on the right. */
export function chatView(state, room, face, name) {
  const open = openPosts(state), team = state.agents.filter((a) => a.team === room).sort((a, b) => state.levels.indexOf(a.level) - state.levels.indexOf(b.level));
  const rail = Object.entries(state.chatRooms).map(([id, label]) => { const n = open.filter((p) => p.room === id).length; return `<button data-chat="${id}" aria-current="${id === room}" style="--team:${state.colors[id] ?? "#0f6466"}" aria-label="${esc(label)}${n ? `, ${n} open` : ""}">${icon(pics[id])}<span>${esc(label)}</span>${n ? `<b>${n}</b>` : ""}</button>`; }).join("");
  const act = (p, what, ic, label, main) => `<button class="${main ? "primary" : ""}" data-post="${p.id}" data-do="${what}">${icon(ic)}<span>${label}</span></button>`;
  const buttons = (p) => p.kind === "concern" && !p.answered ? `<div class="actions">${act(p, "meet", "chat", "Talk about it")}</div>` : !isOpen(p, state) ? "" : `<div class="actions">${p.kind === "done" ? act(p, "see", "eye", "Review", 1) + `<button data-deliver="${esc(p.job)}">${icon("inbox")}<span>Send me the PDF</span></button>` : ""}${p.kind === "help" ? act(p, "meet", "chat", "Talk in the meeting room", 1) + act(p, "retry", "retry", state.jobs.find((j) => j.id === p.job)?.steps[p.step]?.tooMuch ? "Do a lighter version" : "Try again") : ""}${p.kind === "talk" ? act(p, "meet", "chat", "Yes, let's talk", 1) : ""}${p.kind === "offer" ? act(p, "start", "yes", "Yes, start", 1) : ""}${act(p, "later", "later", "Later")}</div>`;
  const posts = state.chat.filter((p) => p.room === room).map((p) => {
    const me = p.from === "me", a = state.agents.find((x) => x.id === p.from), color = p.from === "pa" ? "#13707c" : a?.color ?? "#566766";
    return `<div class="post ${me ? "mine" : ""} ${p.kind} ${isOpen(p, state) ? "open" : ""}" style="--team:${color}">${me ? "" : face(p.from, 0, "small")}<div class="bubble">${me ? "" : `<p class="by"><b>${esc(name(p.from) || "Former agent")}</b>${a ? `<em>${a.level}</em>` : p.from === "pa" ? "<em>Assistant</em>" : ""}</p>`}<p>${esc(p.text).replace(/\n/g, "<br>")}</p>${buttons(p)}<small>${ago(p.at)}</small></div></div>`;
  }).join("");
  return { rail, head: `<h2>${esc(state.chatRooms[room])}</h2>${room === "all" ? `<button id="concerns">${icon("heart")}<span>Any concerns?</span></button>` : ""}<div class="crowd">${team.map((a) => `<button data-who-is="${esc(a.id)}" aria-label="${esc(a.name)}, ${a.level}" data-tip="${esc(a.name)}, ${a.level}" class="${a.leader ? "leader" : ""}" style="--team:${a.color}">${face(a.id, 0, "tiny")}</button>`).join("")}</div>`, posts: posts || `<div class="nothing">${icon("chat")}<small>No messages yet</small></div>` };
}

/** Who is this? Name, place in the team, and the work they have now. */
export function personView(a, state, { face, done, stepState, nowText }) {
  const team = state.agents.filter((x) => x.team === a.team).sort((x, y) => state.levels.indexOf(x.level) - state.levels.indexOf(y.level)), mine = state.jobs.flatMap((j) => j.steps.map((s, i) => ({ j, s, i })).filter((x) => x.s.agentId === a.id));
  const live = mine.find((x) => x.s.status === "working"), next = mine.filter((x) => x.s.status === "waiting" && x.j.running), rest = mine.filter((x) => !["working", "waiting"].includes(x.s.status)).slice(0, 3);
  const row = (x) => `<button class="job" data-pc-of="${esc(`${a.id}/${x.j.id}/${x.i}`)}"><span><b>${esc(x.s.title)}</b><small>${esc(x.j.title)}</small></span><em class="${x.s.status}">${esc(x.s.status === "working" ? `${done(x.s) || 5}%` : stepState(x.s))}</em>${x.s.status === "working" ? `<i style="width:${Math.max(5, done(x.s))}%"></i>` : ""}</button>`;
  return `<div class="top" style="--team:${a.color}">${face(a.id, live ? done(live.s) : 0, live ? "working" : "")}<div><h2>${esc(a.name)}</h2><p>${esc(a.title ?? nowText.role)}, ${esc(state.chatRooms[a.team])}</p></div><button data-close-person aria-label="Close" class="pic">${icon("close")}</button></div>
    <div class="ladder">${team.map((x) => `<button data-who-is="${esc(x.id)}" class="${x.id === a.id ? "on" : ""} ${x.leader ? "leader" : ""}" style="--team:${x.color}">${face(x.id, 0, "tiny")}<b>${esc(x.name)}</b><small>${x.level}</small></button>`).join(icon("up"))}</div>
    ${a.specialty ? `<p class="hint">${esc(a.specialty)}</p>` : ""}
    <h3>${live || next.length ? "Work now" : "No work now"}</h3>${[...(live ? [live] : []), ...next].map(row).join("")}
    ${rest.length ? `<h3>Latest work</h3>${rest.map(row).join("")}` : ""}
    <div class="actions"><button class="primary" data-talk-to="${esc(a.id)}">${icon("chat")}<span>Talk</span></button>${a.id === "l1" ? "" : `<button data-task="${esc(a.id)}">${icon("task")}<span>Give work</span></button>`}<button data-computer="${esc(a.id)}">${icon("computer")}<span>See work</span></button></div>`;
}

/** Your inbox on the laptop: the PDFs your teams sent to you. */
export function inboxView(state, face, name) {
  if (!state.inbox.length) return `<div class="nothing">${icon("inbox")}<small>Say "send that to me" to a team, and their PDF appears here.</small></div>`;
  return `<div class="inbox">${state.inbox.map((x) => `<article style="--team:${state.colors[x.team] ?? "#13707c"}"><a href="/api/file?job=${x.job}&name=${x.name}" target="_blank" class="sheet" aria-label="Open ${esc(x.title)}"><i></i><i></i><i></i><i></i><b>PDF</b></a><div><h3>${esc(x.title)}</h3><p class="who">${face(x.from, 0, "tiny")}<span>${esc(name(x.from))}, ${esc(state.chatRooms[x.team] ?? "")}<small>${ago(x.at)}${x.emailed ? ", also in your email" : ""}</small></span></p><p class="actions"><a class="button" href="/api/file?job=${x.job}&name=${x.name}" target="_blank">Open</a><a class="button" href="/api/file?job=${x.job}&name=${x.name}" download="${esc(x.title.replace(/[\\/:*?"<>|]+/g, " "))}.pdf">Save</a></p></div></article>`).join("")}</div>`;
}
