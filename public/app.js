import { canListen, hasVoices, hold, hush, listen, setMuted, speak, speaking, pause, resume, isPaused } from "./voice.js";
import { helpView, roomKeys } from "./keys.js";
import { dress, icon } from "./icons.js";
import { createBooks, shelvesView } from "./books.js";
import { activityView } from "./activity.js";
import { chatView, inboxView, openPosts, personView } from "./chat.js";
import { ago, boardView, chain, dayCards, esc, kinds, libraryView, picture, problemsView } from "./views.js";

const $ = (s, el = document) => el.querySelector(s);
const roleNames = { researcher: "Researcher", reviewer: "Reviewer", planner: "Planner" };
/** The team office. Department staff have a room of their own. */
const core = () => state.agents.filter((a) => !a.room);
// Your assistant hears about every mistake on this page, so she can show you where it is.
const told = new Set();
function tellCrash(message, file = "", line = 0) { const key = `${message}${line}`; if (told.has(key) || told.size > 10 || /ResizeObserver|Failed to fetch|Load failed/.test(message)) return; told.add(key); fetch("/api/crash", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message, file: file.split("?")[0], line, loaded: performance.timeOrigin }) }).catch(() => {}); }
addEventListener("error", (e) => { if (e.message) tellCrash(e.message, e.filename, e.lineno); });
addEventListener("unhandledrejection", (e) => { const at = String(e.reason?.stack ?? "").match(/([\w-]+\.js)[^:]*:(\d+)/); tellCrash(String(e.reason?.message ?? e.reason), at?.[1], Number(at?.[2] ?? 0)); });
let office, talkTo = null, proposal = null, heard = null, entered = false;
let state, jobId, stepIndex, shown = "";
for (const el of document.querySelectorAll("[data-icon]")) if (el.tagName === "BUTTON") dress(el, el.dataset.icon, el.textContent); else el.innerHTML = icon(el.dataset.icon);

async function post(url, body = {}) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  await refresh();
  return data;
}
let toastTimer;
function toast(message) { $("#toast").textContent = message; clearTimeout(toastTimer); toastTimer = setTimeout(() => ($("#toast").textContent = ""), 6000); }
const attempt = (fn) => async (...args) => { try { await fn(...args); } catch (e) { toast(e.message); } };

/** Small markdown renderer. Everything is escaped first, so file content can't run code. */
function markdown(source) {
  const inline = (s) => esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/(^|\s)\*(\S[^*]*)\*/g, "$1<i>$2</i>")
    .replace(/\[([^\]]+)\]\((https?:[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  const out = [], lines = source.split("\n");
  let para = [], list = "";
  const flush = () => { if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`); para = []; if (list) out.push(`</${list}>`); list = ""; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]; let m;
    if (/^\s*```/.test(l)) { flush(); const code = []; while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i]); out.push(`<pre>${esc(code.join("\n"))}</pre>`); }
    else if ((m = l.match(/^\s*(#{1,6})\s+(.*)/))) { flush(); const h = Math.min(m[1].length + 2, 5); out.push(`<h${h}>${inline(m[2])}</h${h}>`); }
    else if (/^\s*\|/.test(l)) {
      flush(); const rows = [];
      for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) if (!/^[\s|:-]+$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|"));
      i--; out.push(`<div class="scroll"><table>${rows.map((r, n) => `<tr>${r.map((c) => `<${n ? "td" : "th"}>${inline(c.trim())}</${n ? "td" : "th"}>`).join("")}</tr>`).join("")}</table></div>`);
    }
    else if ((m = l.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)/))) {
      const tag = m[1] ? "ol" : "ul";
      if (para.length || (list && list !== tag)) flush();
      if (!list) { out.push(tag === "ol" ? `<ol start="${m[1]}">` : "<ul>"); list = tag; }
      out.push(`<li>${inline(m[2])}</li>`);
    }
    else if (!l.trim()) { if (para.length || !list) flush(); }
    else { if (list) flush(); para.push(l.trim()); }
  }
  flush();
  return out.join("");
}

const stepState = (s) => s.status === "working" ? s.progress || "Working" : { waiting: "Waiting", done: "Ready for your review", approved: "Approved", failed: "Stopped" }[s.status];
const jobState = (j) => {
  const now = j.steps.find((s) => s.status === "working");
  if (now) return `${now.agentName} is working`;
  if (j.running) return "Waiting for a free agent";
  if (j.steps.some((s) => s.status === "failed")) return "Stopped, needs a retry";
  return j.steps.at(-1).status === "approved" ? "Approved" : "Ready for your review";
};
const latestFor = (id) => {
  let best;
  for (const job of state.jobs) job.steps.forEach((step, i) => {
    if (step.agentId !== id) return;
    if (step.status === "working") best = { job, step, i, live: true };
    else if (!best && step.status !== "waiting") best = { job, step, i };
  });
  return best;
};

/** Only touch the page when something changed, so focus and scroll stay put. */
function put(el, html) { if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; return true; } }

function screenFor(id) {
  const w = latestFor(id);
  if (id === "l1") { const b = state.shelf.books.find((x) => x.state === "reading"); return b ? { live: true, title: "Reading a new book", text: `I am reading "${b.title}" and writing a short summary for you.` } : { live: false, title: "Library", text: "Every document of the office is here. Click to search." }; }
  if (!w) return { live: false, title: "Ready for work", text: "Good day. I have no work yet. Give me something from your laptop, or come and talk to me." };
  if (w.live) return { live: true, title: w.step.progress || w.step.title, text: w.step.draft || w.job.title };
  return { live: false, worried: w.step.status === "failed", title: w.step.output, text: `${stepState(w.step)}: ${w.job.title}. ${w.step.error ?? "Click this screen to open it."}` };
}
/** The board in each department room follows its newest job. */
function roomBoards() {
  const out = {};
  for (const kind of ["document", "research", "news"]) {
    const staff = state.agents.filter((a) => a.room === kind), job = state.jobs.find((j) => j.kind === kind && j.steps.some((s) => staff.some((a) => a.id === s.agentId)));
    out[kind] = { title: job?.title ?? "Ready for work", note: job ? (job.running ? "Work in progress" : jobState(job)) : "Choose Give new work on your laptop", steps: staff.map((a) => { const s = job?.steps.find((x) => x.agentId === a.id); return { name: a.name, text: s?.title ?? a.title, state: s?.status ?? "", done: s ? done(s) : 0 }; }) };
  }
  return out;
}

// ---- Your laptop ----
let shelfOpen = "", page = "board", libFiles = [], libTopic = "", libQuery = "";
const titles = { board: "Work board", inbox: "From my team", activity: "Activity", library: "Library", team: "Team", plan: "Schedule", problems: "Problems", work: "" };
/** Open the laptop on one of its pages. The review panel is shared with the agents' monitors. */
async function openLaptop(to = "board") {
  $("#chat").hidden = true; closePerson();
  pcOf = null; $("#computer").hidden = true; $("#laptop").hidden = false; page = to;
  if (to === "work") $("#page-work").append($("#job")); else jobId = undefined;
  if (to === "library") await loadLibrary();
  if (to === "activity") await loadActivity();
  if (to === "inbox") void post("/api/inbox", {});
  await draw(); if (to === "team") await drawDash();
  for (const p of document.querySelectorAll("#laptop .page")) p.scrollTop = 0; // a new page starts at the top
}
async function loadLibrary() { libFiles = await (await fetch(`/api/library?q=${encodeURIComponent(libQuery)}`)).json(); }
function drawLaptop() {
  if ($("#laptop").hidden) return;
  $("#lap-title").textContent = page === "work" ? state.jobs.find((j) => j.id === jobId)?.title ?? "Work" : titles[page];
  $("#lap-back").hidden = page !== "work";
  put($("#lap-face"), face("me", 0, "small"));
  const bad = state.problems.filter((p) => p.level === "problem").length, review = state.jobs.filter((j) => !j.running && j.steps.at(-1).status === "done").length;
  for (const b of document.querySelectorAll("#laptop [data-page]")) { b.setAttribute("aria-current", b.dataset.page === (page === "work" ? "board" : page)); b.dataset.count = { problems: bad, board: review, inbox: state.inbox.filter((x) => !x.seen).length }[b.dataset.page] || ""; }
  $("#page").hidden = !["board", "inbox", "team", "problems", "activity"].includes(page); $("#page-library").hidden = page !== "library"; $("#page-plan").hidden = page !== "plan"; $("#page-work").hidden = page !== "work";
  if (page === "board") put($("#page"), boardView(state, { face, done, doneJob }));
  else if (page === "activity") put($("#page"), activityView(state, acts, actWho, face, nameOf));
  else if (page === "inbox") put($("#page"), inboxView(state, face, nameOf));
  else if (page === "problems") put($("#page"), problemsView(state.problems, state, face));
  else if (page === "library") { put($("#shelves"), shelvesView(state.shelf, shelfOpen, libQuery)); put($("#lib"), libraryView(libFiles, libTopic, libQuery)); }
}

// ---- An agent's computer: their own work in a monitor ----
let pcOf = null, pcBox = "all";
async function openComputer(id, job, i) {
  if (id === "l1") return openLaptop("library");
  $("#chat").hidden = true; closePerson(); pcOf = id; pcBox = state.agents.find((a) => a.id === id)?.leader ? "team" : "all"; $("#laptop").hidden = true; $("#computer").hidden = false; $("#pc-work").append($("#job"));
  if (job) await open(job.id, i); else { jobId = undefined; await draw(); }
}
function closeCovers() { office?.leaveScreen(); pcOf = null; $("#laptop").hidden = $("#computer").hidden = true; }
const boxes = { team: ["Room work", "people", () => false], all: ["All work", "inbox", () => true], now: ["Working on", "clock", (s) => ["working", "waiting"].includes(s.status)], ready: ["Ready for you", "eye", (s) => s.status === "done"], good: ["Approved", "star", (s) => s.status === "approved"], back: ["Sent back", "retry", (s) => s.feedback.length > 0], help: ["Needs help", "warn", (s) => s.status === "failed"] };
function drawComputer() {
  if (!pcOf) return;
  if (!nameOf(pcOf)) return closeCovers();
  const files = state.jobs.flatMap((job) => job.steps.map((step, i) => ({ job, step, i })).filter((x) => x.step.agentId === pcOf)), live = files.find((x) => x.step.status === "working"), show = files.filter((x) => boxes[pcBox][2](x.step));
  const boss = state.agents.find((a) => a.id === pcOf)?.leader, crew = new Set(state.agents.filter((a) => a.team === state.agents.find((x) => x.id === pcOf)?.team).map((a) => a.id)), room = state.jobs.filter((j) => j.steps.some((s) => crew.has(s.agentId)));
  $("#pc-name").textContent = nameOf(pcOf); dress($("#pc-talk"), "chat", `Talk to ${nameOf(pcOf)}`);
  put($("#pc-face"), face(pcOf, live ? doneJob(live.job) : 0, `small ${live ? "working" : ""}`));
  $("#pc-now").textContent = live ? `Working now: ${live.step.progress || live.step.title}` : "Free at the moment";
  $("#pc-title").textContent = jobId ? state.jobs.find((j) => j.id === jobId)?.title ?? "" : boxes[pcBox][0]; $("#pc-back").hidden = !jobId;
  $("#pc-work").hidden = !jobId; $("#computer .split").hidden = Boolean(jobId);
  put($("#pc-boxes"), Object.entries(boxes).filter(([k]) => boss || k !== "team").map(([k, [name, ic, test]]) => { const n = k === "team" ? room.length : files.filter((x) => test(x.step)).length; return `<button data-box="${k}" aria-current="${k === pcBox}">${icon(ic)}<span>${name}</span>${n ? `<b>${n}</b>` : ""}</button>`; }).join(""));
  // The leader keeps the work of the whole room, and you can see how it went from one person to the next.
  if (pcBox === "team") put($("#pc-files"), room.map((j) => `<article class="relayjob"><h3>${picture(j.kind)}<span><b>${esc(j.title)}</b><small>${esc(jobState(j))}, ${ago(j.createdAt)}</small></span></h3><div class="relay">${j.steps.map((s, i) => `${i ? icon("next") : ""}<button data-pc="${esc(`${j.id}/${i}`)}" class="${s.status}">${face(s.agentId, done(s), "small")}<b>${esc(s.agentName ?? nameOf(s.agentId))}</b><small>${esc(s.title)}</small></button>`).join("")}</div></article>`).join("") || `<div class="nothing">${icon("cup")}<small>No work in this room yet</small></div>`);
  else put($("#pc-files"), show.map((x) => `<button class="mail" data-pc="${esc(`${x.job.id}/${x.i}`)}">${picture(x.job.kind)}<span><b>${esc(x.step.title)}</b><small>${esc(x.job.title)}</small></span><span class="meta"><small>${ago(x.step.doneAt ?? x.job.createdAt)}</small><em class="${x.step.status}">${esc(stepState(x.step))}</em></span></button>`).join("") || `<div class="nothing">${icon("cup")}<small>Nothing here</small></div>`);
  put($("#pc-side"), dayCards(files));
}

// ---- Faces and progress rings ----
let faces = [];
/** A face with a ring around it. "p" is how much is finished, from 0 to 100. */
function face(id, p, mood = "", key = "") {
  const a = id === "me" ? { look: 5, name: "You" } : id === "pa" ? state.assistant : state.agents.find((x) => x.id === id), src = a && faces[a.look];
  return `<span class="face ${mood}" style="--p:${p ?? 0}" ${key ? `data-ring="${key}"` : ""}>${src ? `<img src="${src}" alt="">` : `<b>${esc(a?.name[0] ?? "?")}</b>`}</span>`;
}
/** Real progress of one step: "Reading page 4 of 10" is 30 percent. */
function done(s) {
  if (["done", "approved"].includes(s.status)) return 100;
  const m = s.status === "working" && s.progress?.match(/(\d+) of (\d+)/);
  return m ? Math.round(((m[1] - 1) / m[2]) * 100) : 0;
}
/** Choose a person by their face. */
const facePicker = (name, chosen, me, list = core()) => [...(me ? [{ id: "me", name: "You" }] : []), ...list].map((a) => `<label><input type="radio" name="${name}" value="${esc(a.id)}" ${a.id === chosen ? "checked" : ""}><span>${face(a.id, 0)}${esc(a.name)}</span></label>`).join("");
const doneJob = (j) => Math.round(j.steps.reduce((sum, s) => sum + done(s), 0) / j.steps.length);
const icons = { done: "✓", approved: "★", appreciated: "♥", sentBack: "↺", tooMuch: "!", failed: "✕" };

// ---- Team dashboard ----
const nowNames = { working: "Working", waiting: "Waiting", slow: "Slow", stuck: "Stuck", needs: "Needs you", free: "Not working" };
const results = { done: "Finished", failed: "Failed", tooMuch: "Said it was too much", approved: "Approved by you", sentBack: "Sent back by you", appreciated: "Appreciated by you" };
const time = (s) => s === undefined ? "None yet" : s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
const when = (at) => new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
async function drawDash() {
  if ($("#laptop").hidden || page !== "team" || $("#page details")?.open || $("#page").matches(":focus-within")) return; // leave the numbers in peace while you read them
  const team = await (await fetch("/api/team")).json();
  if (page !== "team") return;
  const name = (id) => esc(nameOf(id)), top = (list) => Math.max(1, ...list);
  const bars = (title, value, label) => { const list = team.agents.filter((a) => value(a)), max = top(list.map((a) => value(a) ?? 0)); return `<figure><figcaption>${title}</figcaption>${list.map((a) => `<div class="bar" data-tip="${name(a.id)}: ${label(a)}">${face(a.id, 0, "tiny")}<i><u style="width:${((value(a) ?? 0) / max) * 100}%"></u></i><span>${label(a)}</span></div>`).join("") || `<p class="hint">Numbers appear after the first finished task.</p>`}</figure>`; };
  const maxDay = top(team.days.map((d) => d.finished)), dayName = (d) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { weekday: "short" });
  const groups = [["", "Team office"], ...Object.entries(state.rooms)];
  put($("#page"), `<p class="hint">${team.since ? `Counted from real work since ${when(team.since)}` : ""}</p>${groups.map(([room, label]) => `<h2>${esc(label)}</h2><div class="cards">${team.agents.filter((a) => (a.room ?? "") === room).map((a) => {
      const live = latestFor(a.id), working = live?.live;
      return `<article class="card ${a.now.state}">${face(a.id, working ? doneJob(live.job) : 0, `big ${a.now.state}`)}
        <h3>${name(a.id)}</h3><span class="now ${a.now.state}">${nowNames[a.now.state]}</span>
        <p title="${esc(a.now.text)}">${esc(working ? `${live.step.progress || live.step.title}` : a.verdict)}</p>
        <div class="marks">${[["done", a.finished, "Finished"], ["approved", a.approved, "Approved"], ["appreciated", a.appreciated, "Well done"], ["sentBack", a.sentBack, "Sent back"], ["failed", a.failed, "Failed"]].map(([k, n, t]) => `<span class="mark ${k} ${n ? "" : "none"}" data-tip="${t}: ${n}"><i aria-hidden="true">${icons[k]}</i><b>${n}</b><small>${t}</small></span>`).join("")}</div>
        <span class="actions"><button class="pic" data-computer="${esc(a.id)}" aria-label="Open computer" data-tip="Open computer">${icon("computer")}</button>${!room && team.agents.filter((x) => !x.room).length > 1 && !state.agents.find((x) => x.id === a.id)?.busy ? `<button class="pic" data-remove="${esc(a.id)}" aria-label="Remove ${name(a.id)}" data-tip="Remove ${name(a.id)}">${icon("leave")}</button>` : ""}</span></article>`;
    }).join("")}${!room && core().length < state.maxAgents ? `<button class="card add" id="add-agent">${icon("people")}<b>Add an agent</b></button>` : ""}</div>`).join("")}
    <div class="charts">${bars("Tasks finished", (a) => a.finished, (a) => a.finished)}${bars("Average time for a task", (a) => a.averageSeconds, (a) => time(a.averageSeconds))}
      <figure><figcaption>Finished in the last 7 days</figcaption><div class="days">${team.days.map((d) => `<div data-tip="${dayName(d.day)}: ${d.finished}"><b>${d.finished || ""}</b><i style="height:${(d.finished / maxDay) * 100}px"></i><small>${dayName(d.day)}</small></div>`).join("")}</div></figure></div>
    <div><h2>Latest activity</h2><div class="feed">${team.recent.map((w) => `<div>${face(w.agentId, 0, "tiny")}<i class="${w.result}" aria-hidden="true">${icons[w.result]}</i><p>${results[w.result]}<small>${esc(w.title)}</small></p></div>`).join("") || "<p>Nothing yet.</p>"}</div></div>
    <details><summary>All numbers</summary><div class="scroll"><table><tr><th>Agent</th><th>Performance</th><th class="n">Finished</th><th class="n">Average time</th><th class="n">Failed</th><th class="n">Too much</th><th class="n">Sent back</th><th class="n">Approved</th><th class="n">Well done</th></tr>
      ${team.agents.map((a) => `<tr><td>${name(a.id)}</td><td>${esc(a.verdict)}</td><td class="n">${a.finished}</td><td class="n">${time(a.averageSeconds)}</td><td class="n">${a.failed}</td><td class="n">${a.tooMuch}</td><td class="n">${a.sentBack}</td><td class="n">${a.approved}</td><td class="n">${a.appreciated}</td></tr>`).join("")}</table></div>
      <p class="hint">Average time leaves out waiting for the AI model. Slow means over one and a half times the usual time for that task. Stuck means no progress for 3 minutes.</p></details>`);
}

// ---- You: sit, present, change the view ----
function sitOrStand() {
  const result = office?.sit();
  if (result === "far") toast("Walk closer to a free chair, then sit down.");
  else if (result === "stage") toast("End your presentation first.");
  drawSit();
}
const drawSit = () => dress($("#sit"), office?.sitting ? "body" : "chair", office?.sitting ? "Stand up" : "Sit down");
function changeView() { const seen = office?.toggleView(); dress($("#view"), seen ? "eye" : "body", seen ? "Look through my eyes" : "See myself"); }
/** Shake hands. */
async function shake(id) { if (office && !office.greet(id, "shake")) return toast(`${nameOf(id)} is walking. Try again in a moment.`); await post("/api/shake", { agentId: id }); }

// ---- Your office: call people in, give them work, let them go ----
let hereRoom = "";
async function callIn(ids, on) { if (on && state.agents.filter((a) => office?.isCalled(a.id)).length + ids.length > (office?.guestSeats ?? 9)) throw new Error("Your office is full. Let someone go first."); for (const id of ids) office?.call(id, on); if (!on && ids.includes(talkTo)) endTalk(); await post("/api/call", { ids, on }); }
function drawRoom() {
  const open = entered && office && hereRoom === "mine" && !state.meeting;
  $("#room").hidden = !open;
  if (!open) return;
  const away = core().filter((a) => !office.isCalled(a.id)), others = state.agents.filter((a) => a.room), pic = (attrs, name, label, cls = "") => `<button class="pic ${cls}" ${attrs} aria-label="${esc(label)}" data-tip="${esc(label)}">${icon(name)}</button>`;
  put($("#room"), core().map((a) => {
    const live = latestFor(a.id), called = office.isCalled(a.id), here = office.isHere(a.id);
    return `<div class="guest ${here ? "here" : called ? "coming" : ""}">${face(a.id, live?.live ? doneJob(live.job) : 0, live?.live ? "working" : "")}<b>${esc(a.name)}</b><small>${here ? "Here" : called ? "Coming" : live?.live ? "Working" : ""}</small>
      <div>${called ? pic(`data-release="${esc(a.id)}"`, "leave", `Let ${a.name} go`) : pic(`data-call="${esc(a.id)}"`, "call", `Call ${a.name}`, "primary")}${pic(`data-task="${esc(a.id)}"`, "task", `Give ${a.name} work`)}</div></div>`;
  }).join("") + (away.length > 1 ? `<button class="primary" id="call-all">${icon("call")} Everyone</button>` : away.length === 0 && core().length > 1 ? `<button id="release-all">${icon("leave")} Everyone</button>` : "") + `<div class="others">${others.map((a) => { const on = office.isCalled(a.id), label = on ? `Let ${a.name} go` : `Call ${a.name}, ${state.rooms[a.room]}`; return `<button class="${on ? "here" : ""}" data-${on ? "release" : "call"}="${esc(a.id)}" aria-label="${esc(label)}" data-tip="${esc(label)}">${face(a.id, 0, "tiny")}</button>`; }).join("")}</div>`);
}

let slides = [], slideAt = 0, presenter = null; // presenter: the agent who presents, or null when it is you
/** Turn text with headings into slides that fit the screen. */
function toSlides(source, title) {
  const plain = (t) => t.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`>]/g, "").replace(/\s+/g, " ").trim();
  const out = [{ title, lines: [] }];
  let head = title, lines = [], size = 0;
  const flush = () => { if (lines.length) out.push({ title: head, lines }); lines = []; size = 0; };
  for (const raw of source.split("\n")) {
    if (/^\s*#{1,6}\s/.test(raw)) { flush(); head = plain(raw.replace(/^\s*#+\s*/, "")); continue; }
    if (/^\s*(\||```|---)/.test(raw)) continue;
    const text = plain(raw.replace(/^\s*([-*•]|\d+[.)])\s+/, ""));
    for (const part of text.length > 150 ? text.split(/(?<=[.!?])\s+/) : [text]) {
      if (!part) continue;
      const rows = Math.ceil(part.length / 46) + 0.3;
      if (size + rows > 8 || lines.length >= 5) flush();
      lines.push(part); size += rows;
    }
  }
  flush();
  return out.slice(0, 40);
}
async function goSlide(i) {
  if (presenter) hush();
  slideAt = Math.max(0, Math.min(slides.length - 1, i));
  const slide = slides[slideAt], by = presenter;
  drawSlides();
  office?.present({ ...slide, count: `${slideAt + 1} / ${slides.length}` }, by);
  await post("/api/slide", { title: slide.title, text: slide.lines.join(" "), agentId: by, n: slideAt, total: slides.length });
}
function drawSlides() {
  $("#slides").hidden = !slides.length; $("#me").hidden = Boolean(slides.length) || !office;
  $("#slide-who").innerHTML = face(presenter ?? "me", 0, "tiny");
  $("#slide-count").textContent = `${slideAt + 1} / ${slides.length}`;
  $("#slide-back").disabled = !slideAt; $("#slide-next").disabled = slideAt === slides.length - 1;
}
/** An agent walks to the screen, then talks through each slide. You can interrupt, go back, or stop. */
async function agentPresents(id) {
  office?.present({ ...slides[0], count: "" }, id); drawSlides();
  if (!office || await office.onStage(id)) if (presenter === id && slides.length) await goSlide(0);
}
/** Called when an agent has finished saying a slide. */
function slideSaid(line, cut) {
  if (cut || line.slide === undefined || line.agentId !== presenter || line.slide !== slideAt) return;
  setTimeout(attempt(async () => { if (line.agentId !== presenter || line.slide !== slideAt) return; if (slideAt < slides.length - 1) await goSlide(slideAt + 1); else await endSlides(); }), 700);
}
/** Afterwards, the team raises their hands with questions and comments. */
async function endSlides(ask = true) {
  if (!slides.length) return;
  const by = presenter;
  if (by) hush();
  slides = []; presenter = null; drawSlides(); office?.present(null);
  if (!ask || !state.meeting) return;
  if (!by) return sendWords("That was my presentation. Do you have a question or a comment?");
  for (const id of state.meetingIds) if (id !== by) hands.add(id);
  drawHands();
}
function openPresent(who = "me") {
  if (slides.length) return toast("End this presentation first.");
  const f = $("#present-form"); f.reset(); $(".error", f).textContent = "";
  $("#present-who").innerHTML = `<legend class="sr">Who will present?</legend>${facePicker("who", who, true, state.agents.filter((a) => a.id === who || canPresent(a.id)))}`;
  if (who === "me") office?.present({ title: "Ready to present", lines: [], count: "" }); // your character walks up to the screen
  syncPresent();
  $("#present-dialog").showModal();
}
/** Everyone with finished work can present it, in every team. */
const canPresent = (id) => state.jobs.some((j) => j.steps.some((s) => s.agentId === id && ["done", "approved"].includes(s.status) && s.output.endsWith(".md")));
/** You can present any finished work. An agent presents their own. */
function syncPresent() {
  const f = $("#present-form"), who = f.who.value, mine = who === "me";
  const work = state.jobs.flatMap((j) => j.steps.filter((s) => ["done", "approved"].includes(s.status) && s.output.endsWith(".md") && (mine || s.agentId === who)).map((s) => ({ value: `${j.id}/${s.output}`, name: j.title, label: `${s.title} (${j.title})` })));
  f.from.innerHTML = (mine ? '<option value="">None</option>' : work.length ? "" : '<option value="">No finished work yet</option>') + work.map((w) => `<option value="${esc(w.value)}" data-name="${esc(w.name)}">${esc(w.label)}</option>`).join("");
  $("#own-slides").hidden = !mine; nameSlides(true);
}
function nameSlides(replace) { const f = $("#present-form"), name = f.from.selectedOptions[0]?.dataset.name ?? ""; if (replace || !f.elements.title.value) f.elements.title.value = name.slice(0, 90); }

// ---- Work that waits for you: finished, stopped, or a question ----
function notices() {
  const list = [];
  for (const job of state.jobs) {
    if (job.running) continue;
    let i = job.steps.findIndex((s) => s.status === "failed");
    const kind = i < 0 ? "done" : job.steps[i].tooMuch ? "question" : "problem";
    if (i < 0) i = job.steps.length - 1;
    const step = job.steps[i];
    if (kind === "done" && step.status !== "done") continue;
    list.push({ job, step, i, kind, key: `${job.id}/${i}/${kind}/${step.feedback.length}` });
  }
  return list.sort((a, b) => (a.kind === "done") - (b.kind === "done"));
}
const noticeFor = (id) => notices().find((n) => n.step.agentId === id);
// ---- Group chats ----
const chatWaits = []; // rooms where somebody is writing an answer
let chatRoom = localStorage.getItem("chat-room") ?? "all", chatWas = "";
function drawChat() {
  const n = openPosts(state).length, b = $("#chat-open"); b.dataset.count = n || "";
  b.setAttribute("aria-label", n ? `Team chats, ${n} need you` : "Team chats");
  if ($("#chat").hidden) return;
  if (!state.chatRooms[chatRoom]) chatRoom = "all";
  const v = chatView(state, chatRoom, face, nameOf), box = $("#chat-posts"), end = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  put($("#chat-rail"), v.rail); put($("#chat-head"), v.head);
  if (put(box, v.posts + (chatWaits.includes(chatRoom) ? '<div class="typing" aria-label="Someone is writing"><i></i><i></i><i></i></div>' : "")) && (end || chatWas !== chatRoom)) box.scrollTop = 1e9;
  chatWas = chatRoom;
}
function openChat(room) { closeCovers(); closePerson(); $("#chat").hidden = false; chatWas = ""; if (room) { chatRoom = room; localStorage.setItem("chat-room", room); } drawChat(); }
async function onPost(id, what) {
  const p = state.chat.find((x) => x.id === id); if (!p) return;
  if (what === "see") { $("#chat").hidden = true; return openComputer(p.from, state.jobs.find((j) => j.id === p.job), p.step); }
  if (what === "retry") return post("/api/steps", { job: p.job, step: p.step, action: state.jobs.find((j) => j.id === p.job)?.steps[p.step]?.tooMuch ? "light" : "retry" });
  if (what === "meet" && state.meeting) throw new Error("End the meeting first, then you can talk one to one.");
  const { meet } = await post("/api/chat/answer", { id, yes: what !== "later" });
  if (meet) await meetWith(meet, id);
}
/** You and one person walk to the meeting room, sit down and talk. */
async function meetWith(id, about) {
  $("#chat").hidden = true; closePerson(); endTalk();
  if (!office) return startTalk(id);
  toast(`You and ${nameOf(id)} are walking to the meeting room.`);
  if (!await office.meet(id)) return;
  startTalk(id); await post("/api/meet", { id: about });
}

// ---- Who is this? ----
let personOf = null, pointer = [200, 200];
function drawPerson() {
  const a = state.agents.find((x) => x.id === personOf), box = $("#person"); box.hidden = !a; if (!a) return;
  put(box, personView(a, state, { face, done, stepState, nowText: { role: roleNames[a.role] } }));
}
function showPerson(id) {
  if (id === "pa" || introAt >= 0 || state.meeting) return startTalk(id);
  personOf = id; drawPerson(); const box = $("#person"), h = $("header").offsetHeight + 8;
  box.style.left = `${Math.max(70, Math.min(pointer[0] + 40, innerWidth - box.offsetWidth - 16))}px`; box.style.top = `${Math.max(h, Math.min(pointer[1] - 120, innerHeight - box.offsetHeight - 12))}px`;
}
function closePerson() { personOf = null; $("#person").hidden = true; }

async function onNotice(key, what) {
  const n = notices().find((x) => x.key === key);
  if (!n) return;
  if (what === "see") { if (nameOf(n.step.agentId)) await openComputer(n.step.agentId, n.job, n.i); else await openWork(n.job.id, n.i); }
  else if (what === "visit") { office?.visit(n.step.agentId); startTalk(n.step.agentId); }
  else await post("/api/steps", { job: n.job.id, step: n.i, action: what });
}

// ---- Talking ----
const nameOf = (id) => (id === "pa" ? state.assistant?.name : state.agents.find((a) => a.id === id)?.name) ?? "", lookOf = (id) => (id === "pa" ? state.assistant : state.agents.find((a) => a.id === id))?.look ?? 0;
function hearNew() {
  const latest = state.speech.at(-1)?.id ?? 0;
  if (heard === null || !entered) { heard = latest; return; }
  if (introAt >= 0) return; // after the introductions
  for (const line of state.speech.filter((l) => l.id > heard)) {
    // Nobody breaks into a meeting or your talk with someone else. The group chats show it instead.
    if (line.room === "notice" && (state.meeting || (talkTo && talkTo !== line.agentId))) continue;
    speak({ ...pausing(line.agentId, nameOf(line.agentId)),
      text: line.text, isFemale: office?.isFemale(line.agentId) ?? true, look: lookOf(line.agentId),
      onStart() { office?.thinking(null); office?.talking(line.agentId, true); $("#subtitle").innerHTML = `<b>${esc(nameOf(line.agentId))}:</b> ${esc(line.text)}`; $("#hint").hidden = true; },
      onEnd(cut) { office?.talking(line.agentId, false); $("#subtitle").textContent = ""; slideSaid(line, cut); },
    });
  }
  heard = Math.max(heard, latest);
}
const hands = new Set();
function drawHands() {
  if (!state.meeting) hands.clear();
  for (const id of hands) if (!nameOf(id)) hands.delete(id);
  // The question round after you explain a plan: who is thinking, who has a question, and for whom it is clear.
  const round = state.round, busy = round?.list.some((s) => ["thinking", "ready", "asking"].includes(s.state));
  office?.hands(new Set([...hands, ...(round?.list.filter((s) => ["ready", "asking"].includes(s.state)).map((s) => s.id) ?? [])]));
  if (round && !hands.size) {
    const says = { thinking: ["dots", "thinks about it"], ready: ["hand", "has a question"], asking: ["chat", "asks you now"], clear: ["yes", "understands it"], doubt: ["warn", "will write to you"] };
    $("#hands").hidden = false; $("#hands").classList.add("round");
    put($("#hands"), `<div class="seats">${round.list.map((s) => `<span class="${s.state}" data-tip="${esc(nameOf(s.id))} ${says[s.state][1]}" aria-label="${esc(nameOf(s.id))} ${says[s.state][1]}">${face(s.id, 0, "small")}<i>${icon(says[s.state][0])}</i><small>${esc(nameOf(s.id))}</small></span>`).join("")}</div>${round.asking ? `<button id="round-next">${icon("leave")}<span>Next person</span></button>` : busy ? "" : `<button id="round-end">${icon("yes")}<span>End the meeting</span></button>`}`);
    return;
  }
  $("#hands").classList.remove("round");
  $("#hands").hidden = !hands.size;
  put($("#hands"), `<b>Who may speak?</b>${[...hands].map((id) => `<button data-allow="${esc(id)}">${esc(nameOf(id))}</button>`).join("")}${hands.size > 1 ? '<button class="primary" id="allow-all">Everyone, one by one</button>' : ""}`);
}
/** You allow someone to speak. Their hand goes down and they answer. */
async function allow(ids) {
  for (const id of ids) hands.delete(id);
  drawHands(); office?.thinking(ids[0]);
  const quick = setInterval(refresh, 600);
  try { await Promise.all(ids.map((agentId) => post("/api/turn", { agentId }))); } finally { clearInterval(quick); }
}
async function praise(id) { office?.greet(id, "pat"); office?.cheer(id); $("#subtitle").innerHTML = "<b>You:</b> Well done! I appreciate your work."; await post("/api/appreciate", { agentId: id }); }
function startTalk(id) {
  if (introAt >= 0) return;
  if (state.meeting && !state.meetingIds.includes(id)) return toast("End the meeting first, then you can talk to them.");
  if (state.meeting) return hands.has(id) ? void attempt(allow)([id]) : toast(`Ask something first, then ${nameOf(id)} can raise a hand.`); talkTo = id; office?.select(id); office?.look(id); drawTalk(); if (!canListen) $("#talk").text.focus(); }
$("#talk").text.addEventListener("input", (e) => hold(Boolean(e.target.value))); // typing is also your turn
function endTalk() { if ($("#talk").contains(document.activeElement)) document.activeElement.blur(); if (talkTo) { office?.endMeet(talkTo); if (!state.meeting) { hush(); $("#subtitle").textContent = ""; } } talkTo = null; $("#talk").text.value = ""; hold(false); office?.select(null); setProposal(null); drawTalk(); }
function drawTalk() {
  if (talkTo && !nameOf(talkTo)) talkTo = null;
  $("#talk").hidden = !entered || !(talkTo || state.meeting || introAt >= 0);
  const pa = talkTo === "pa"; $("#pa-day").hidden = $("#pa-bugs").hidden = !pa;
  put($("#talk-to"), talkTo ? `${face(talkTo, 0, "small")}<span>${esc(nameOf(talkTo))}</span>` : `${icon("people")}<span>Everyone</span>`);
  $("#talk-shake").hidden = !talkTo; $("#talk-task").hidden = !talkTo || pa || talkTo === "l1";
  $("#talk-present").hidden = !talkTo || !canPresent(talkTo);
  $("#talk-end").hidden = !talkTo;
  $("#talk-praise").hidden = !talkTo; drawHands();
  $("#talk-work").hidden = !talkTo || !latestFor(talkTo);
  dress($("#meeting-toggle"), state.meeting ? "leave" : "people", state.meeting ? "End the meeting" : "Call a meeting"); $("#meeting-toggle").classList.toggle("on", state.meeting); drawRoom();
}
function setProposal(p) { proposal = p; $("#proposal").hidden = !p; if (p) $("#proposal p").textContent = p.redo ? `Should ${nameOf(p.agentId)} redo "${p.redo.title}" with this feedback? "${p.instructions}"` : `Should ${nameOf(p.agentId)} start this? "${p.instructions}"`; }
async function acceptProposal() { const p = proposal; setProposal(null); if (p.redo) return void (await post("/api/steps", { job: p.redo.job, step: p.redo.step, action: "feedback", comment: p.instructions })); office?.call(p.agentId, false); await post("/api/jobs", { kind: p.kind, agentId: p.agentId, instructions: p.instructions }); }
// ---- Introductions: everyone says who they are, then all walk to work ----
let introAt = -1, introList = [];
const startWork = /^((ok|okay|alright|please|now|so|everyone|everybody|team|guys|let'?s|and|then)[,.!]?\s+)*(get|go|start|star|back)\b.*\bwork(ing)?\b[\s.!]*(everyone|everybody|please|now|team)?[.!]*$/i;
const helloOf = (a) => a.id === "pa" ? `Good day, and welcome. I'm ${a.name}, your personal assistant. I watch the whole project, tell you about problems, and give you a summary every day.`
  : a.room ? `Hello, I'm ${a.name}, ${a.title.toLowerCase()} in the ${state.rooms[a.room]} room. ${a.specialty}` : `Hello, I'm ${a.name}. I'm a ${roleNames[a.role].toLowerCase()} in the team office. ${a.specialty || { researcher: "I read and collect information.", reviewer: "I check the work and find problems.", planner: "I explain things and make plans." }[a.role]}`;
function startIntro() {
  office?.gather(); introList = [{ ...state.assistant }, ...state.agents]; $("#intro").hidden = false; $("#me").hidden = true;
  put($("#intro-faces"), introList.map((a) => `<span data-who="${esc(a.id)}">${face(a.id, 0, "small")}</span>`).join(""));
  introduce(0); drawTalk();
}
function introduce(i) {
  if (i >= introList.length) return everyoneToWork();
  introAt = i; hush();
  const a = introList[i];
  document.querySelectorAll("#intro-faces [data-who]").forEach((el, n) => { el.className = n === i ? "on" : n < i ? "said" : ""; });
  speak({ ...pausing(a.id, a.name), text: helloOf(a), isFemale: office?.isFemale(a.id) ?? true, look: a.look,
    onStart() { office?.speaker(a.id); office?.talking(a.id, true); $("#subtitle").innerHTML = `<b>${esc(a.name)}${a.room ? `, ${esc(state.rooms[a.room])}` : ""}:</b> ${esc(helloOf(a))}`; },
    onEnd(cut) { office?.talking(a.id, false); $("#subtitle").textContent = ""; if (!cut && introAt === i) setTimeout(() => { if (introAt === i) introduce(i + 1); }, 250); } });
}
/** Everybody walks to their own desk. After the introductions you walk along. */
async function everyoneToWork(words = "") {
  const first = introAt >= 0; introAt = -1; hush(); $("#intro").hidden = true; $("#talk").text.value = "";
  if (state.meeting) { await endSlides(false); await post("/api/meeting", { action: "end" }); }
  endTalk(); $("#me").hidden = !office; office?.toWork(first); drawTalk();
  if (words) { $("#subtitle").innerHTML = `<b>You:</b> ${esc(words)}`; setTimeout(() => { if (!speaking()) $("#subtitle").textContent = ""; }, 3500); }
}
let turnId = 0;
const stopWords = /^((ok|okay|please|[a-z]+,)\s+)*(stop|pause|wait|hold on|one moment|one second)(\s+(please|there|now|talking|a moment|a second|for a moment))*[.!]*$/i;
const goOnWords = /^((ok|okay|please|yes|now|[a-z]+,|you can|you may)[,.]?\s+)*(continue|go on|carry on|keep going|resume|go ahead)(\s+(please|now|talking))*[.!]*$/i;
/** The subtitle shows where they stopped. */
const pausing = (id, name) => ({
  onPause(said, rest) { office?.talking(id, false); $("#subtitle").innerHTML = `<b>${esc(name)}:</b> ${esc(said)}<i class="stopped" aria-label="stopped here"></i><span class="unsaid">${esc(rest)}</span>`; drawStop(); },
  onResume() { office?.talking(id, true); for (const el of document.querySelectorAll("#subtitle .stopped")) el.remove(); $("#subtitle .unsaid")?.classList.remove("unsaid"); drawStop(); },
});
function drawStop() { const b = $("#stop"); b.hidden = !speaking(); dress(b, isPaused() ? "play" : "pause", isPaused() ? "Continue" : "Stop at this word"); }
setInterval(drawStop, 250);
async function sendWords(words) {
  if (!words.trim()) return;
  // "Stop" and "continue" keep the exact word.
  if (stopWords.test(words.trim()) && (speaking() || isPaused())) { pause(); return; }
  if (goOnWords.test(words.trim()) && isPaused()) { resume(); return; }
  hush();
  if (startWork.test(words.trim()) && words.trim().split(/\s+/).length < 9) return everyoneToWork(words);
  if (introAt >= 0) { $("#talk").text.value = ""; toast("Say \"get started to work\" and everyone goes to their desks."); return introduce(introAt); }
  const yes = /^(yes|yeah|yep|ok|okay|sure|go ahead|please do|start)\b/i.test(words.trim()), about = talkTo ? noticeFor(talkTo) : undefined;
  const called = meetingWith(words); if (called) { $("#subtitle").innerHTML = `<b>You:</b> ${esc(words)}`; return startMeeting(called); }
  const settled = async (action) => { $("#subtitle").innerHTML = `<b>You:</b> ${esc(words)}`; await post("/api/said", { text: words, agentId: talkTo }); await action(); };
  if (proposal && yes) return settled(acceptProposal);
  // One to one, you can answer their question or approve their work by just saying so.
  if (about?.kind === "question" && yes) return settled(() => onNotice(about.key, "light"));
  if (about?.kind === "done" && /^((yes|ok|okay|great|good|thanks|thank you)[,.!]?\s+)?(i approve|approved?\b|it'?s approved|i accept)/i.test(words.trim())) {
    return settled(async () => { await post("/api/steps", { job: about.job.id, step: about.i, action: "approve" }); toast(`Approved: ${about.job.title}`); });
  }
  const redo = about?.kind === "done" && !about.step.automatic && /\b(shorter|longer|simpler|clearer|fix|change|rewrite|redo|add|remove|too (long|short|hard|difficult))\b/i.test(words) && { job: about.job.id, step: about.i, title: about.job.title };
  setProposal(null); hands.clear(); drawHands();
  office?.youTalk(false, Math.min(8, 1 + words.split(/\s+/).length * 0.35));
  const mine = ++turnId; // speaking again cancels the answer you were waiting for
  office?.thinking(talkTo ?? "all");
  $("#subtitle").innerHTML = `<b>You:</b> ${esc(words)}`;
  const quick = setInterval(refresh, 600); // hear each answer as soon as it is ready
  try { const { proposal: p, hands: up } = await post("/api/talk", { text: words, agentId: talkTo }); if (up && mine === turnId) { up.forEach((id) => hands.add(id)); drawHands(); }
    if (mine === turnId && (p || redo)) setProposal(redo ? { agentId: talkTo, instructions: words, redo } : p); }
  finally { clearInterval(quick); if (mine === turnId) office?.thinking(null); }
}
// ---- Call a meeting: everyone, whole departments, or only some people ----
let invited = new Set();
function openMeeting() { closeCovers(); closePerson(); invited = new Set(talkTo && talkTo !== "pa" ? state.agents.filter((a) => a.id === talkTo).map((a) => a.id) : []); drawInvite(); $("#meet-dialog").showModal(); }
function drawInvite() {
  const teams = Object.keys(state.colors).map((t) => [t, state.agents.filter((a) => a.team === t).sort((a, b) => state.levels.indexOf(a.level) - state.levels.indexOf(b.level))]).filter(([, l]) => l.length), all = state.agents.every((a) => invited.has(a.id));
  put($("#meet-who"), `<button type="button" class="whole" data-invite="all" aria-pressed="${all}">${icon("people")}<b>Everyone</b></button><div class="teams">${teams.map(([t, list]) => `<section style="--team:${state.colors[t]}"><button type="button" class="whole" data-invite="team ${t}" aria-pressed="${list.every((a) => invited.has(a.id))}"><b>${esc(state.chatRooms[t])}</b></button><div>${list.map((a) => `<button type="button" data-invite="${esc(a.id)}" aria-pressed="${invited.has(a.id)}" class="${a.leader ? "leader" : ""}">${face(a.id, 0, "small")}<b>${esc(a.name)}</b><small>${a.level}</small></button>`).join("")}</div></section>`).join("")}</div>`);
  const go = $("#meet-go"); go.disabled = !invited.size; go.textContent = invited.size ? `Call ${invited.size === state.agents.length ? "everyone" : invited.size === 1 ? nameOf([...invited][0]) : `${invited.size} people`}` : "Choose who comes";
}
function invite(what) {
  const ids = what === "all" ? state.agents.map((a) => a.id) : what.startsWith("team ") ? state.agents.filter((a) => a.team === what.slice(5)).map((a) => a.id) : [what], on = !ids.every((id) => invited.has(id));
  for (const id of ids) on ? invited.add(id) : invited.delete(id); drawInvite();
}
async function startMeeting(ids) {
  endTalk(); await endSlides(false); for (const a of state.agents) office?.call(a.id, false);
  await post("/api/meeting", { action: "start", ids }); await refresh(); office?.goTo("meeting"); // the table is ready for this many people
}
/** "Call a meeting with Documents and Leo" */
function meetingWith(words) {
  if (!/\b(call|start|have|hold|begin)\b.*\bmeeting\b/i.test(words) || state.meeting) return null;
  if (/\b(everyone|everybody|all)\b/i.test(words)) return state.agents.map((a) => a.id);
  const has = (n) => new RegExp(`\\b${n.replace(/[^\p{L}\p{N} ]/gu, ".")}`, "iu").test(words), hits = state.agents.filter((a) => has(a.name) || has(state.chatRooms[a.team].replace(/s$/, ""))).map((a) => a.id);
  return hits.length ? hits : null;
}

// ---- Activity: what you, each person and each team did ----
let acts = [], actWho = "every";
async function loadActivity() { acts = (await (await fetch("/api/activity")).json()).list; }
async function openHistory() {
  const lines = await (await fetch("/api/history")).json();
  let day = "";
  $("#history-lines").innerHTML = lines.map((l) => {
    const at = new Date(l.at), date = at.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    const heading = date === day ? "" : `<h3>${esc(date)}</h3>`; day = date;
    const place = l.room === "meeting" ? " in the meeting" : l.who === "Manager" && l.agentId && nameOf(l.agentId) ? ` to ${nameOf(l.agentId)}` : "";
    return `${heading}<p><small>${at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</small> <b>${esc((l.who === "Manager" ? "You" : l.who) + place)}:</b> ${esc(l.text)}</p>`;
  }).join("") || "<p>Nobody has said anything yet.</p>";
  $("#history-dialog").showModal();
  $("#history-lines").scrollTop = 1e9;
}
/** Open one piece of work on your laptop. */
async function openWork(id, step) { await openLaptop("work"); await open(id, step); }

async function drawJob() {
  const job = state.jobs.find((j) => j.id === jobId);
  const box = $("#job");
  if (!job) {
    shown = "";
    put(box, "<h2>This work is gone</h2>");
    return;
  }
  const step = job.steps[stepIndex] ?? job.steps[0];
  const { draft, progress, ...stable } = step;
  const key = JSON.stringify([job.id, stepIndex, stable, job.running, job.email, state.emailReady, job.steps.map((s) => s.status), job.log?.length]);
  if (key !== shown) {
    shown = key;
    const finished = ["done", "approved"].includes(step.status);
    const isReport = step.output === "report.md" && finished, table = finished && { "papers.md": "papers.csv", "abstracts.md": "abstracts.csv" }[step.output], canEmail = isReport && (job.kind === "news" || step.status === "approved");
    const fileUrl = (name) => `/api/file?job=${job.id}&name=${name}`;
    const body = finished && !isReport ? await (await fetch(fileUrl(step.output))).text() : "";
    if (shown !== key) return;
    const typed = $("#feedback textarea")?.value ?? "";
    box.dataset.html = "";
    box.innerHTML = `<div class="jobhead">${picture(job.kind)}<div><b>${kinds[job.kind][0]}</b><small>${esc(jobState(job))}, started ${when(job.createdAt)}</small></div>${job.running ? "" : `<button data-act="delete">Delete</button>`}</div>
      ${job.email ? `<p class="note">${esc(job.email)}</p>` : ""}
      <div class="steps flow">${job.steps.map((s, i) => `<button data-step="${i}" class="${s.status}" aria-pressed="${s === step}">${face(s.agentId, done(s), s.status, `s${i}`)}<b>${esc(s.title)}</b><small>${esc(s.agentName ? `${s.agentName}: ` : "")}<span data-state="${i}">${esc(stepState(s))}</span></small></button>`).join("")}</div>
      ${step.notes.map((n) => `<p class="note">${esc(n)}</p>`).join("")}
      ${step.error ? `<p class="error">${esc(step.error)}</p><p class="actions">${step.tooMuch ? `<button data-act="light" class="primary">Yes, do the lighter version</button>` : `<button data-act="retry" class="primary">Retry</button>`}</p>` : ""}
      ${isReport ? `<div class="actions" style="margin-bottom:12px"><a href="${fileUrl("report.pdf")}" target="_blank">Open the PDF</a><a href="${fileUrl("report.md")}" target="_blank">Open the text version</a></div><iframe src="${fileUrl("report.pdf")}" title="Report"></iframe>` : ""}
      ${table ? `<p class="actions" style="margin-bottom:12px"><a class="button" href="${fileUrl(table)}" download="${table}">Download the table</a><span class="hint">It opens in Google Sheets and Excel.</span></p>` : ""}
      ${body ? `<div class="doc">${markdown(body)}</div>` : ""}
      ${step.status === "working" ? `<p class="draft"></p>` : ""}
      ${finished && !job.running ? `<form id="feedback">
        ${step.automatic ? "" : `<label>Your feedback<textarea rows="3" placeholder="Make it shorter and explain the method more"></textarea></label>`}
        <div class="actions">${stepIndex === job.steps.length - 1 ? `<button type="button" data-deliver="${job.id}">Send me the PDF</button>` : ""}${step.automatic ? "" : `<button class="primary">Send back with feedback</button>`}
        ${step.status === "done" ? `<button type="button" data-act="approve">Approve</button>` : ""}
        ${canEmail ? `<button type="button" data-act="email">Email it to me</button>` : isReport ? `<span class="hint">After you approve it, you can email it.</span>` : ""}</div>
        ${stepIndex < job.steps.length - 1 && !step.automatic ? `<p class="hint">Sending it back also updates the steps after it.</p>` : ""}</form>` : ""}
      ${job.log?.length ? `<details class="log"><summary>What happened</summary>${job.log.map((l) => `<p><small>${when(l.at)}</small> ${esc(l.text)}</p>`).join("")}</details>` : ""}`;
    const area = $("#feedback textarea");
    if (area && box.dataset.for === `${job.id}/${stepIndex}`) area.value = typed;
    box.dataset.for = `${job.id}/${stepIndex}`;
  }
  job.steps.forEach((s, i) => { const el = $(`[data-state="${i}"]`); if (el) el.textContent = stepState(s); $(`#job [data-ring="s${i}"]`)?.style.setProperty("--p", done(s)); });
  if ($(".draft")) $(".draft").textContent = draft || "Working on it. Local AI models can take a few minutes.";
}

async function draw() {
  $("#ai").textContent = `AI: ${state.ai.model} (${state.ai.provider === "claude" ? "Claude, online" : "on this computer"})`;
  state.boards = roomBoards();
  office?.update(state, screenFor);
  drawSit(); drawTalk(); drawChat(); if (personOf) drawPerson(); hearNew();
  const news = $("#news");
  if (!news.contains(document.activeElement)) { news.rest.checked = state.rest.enabled; news.restTime.value = state.rest.time; news.restMinutes.value = state.rest.minutes; news.enabled.checked = state.news.enabled; news.time.value = state.news.time; const w = state.news.weekly; news.weekly.checked = Boolean(w?.enabled); news.day.value = w?.day ?? 1; news.topics.value = w?.topics ?? ""; news.sites.value = w?.sites ?? ""; news.daily.checked = state.daily.enabled; news.dailyTime.value = state.daily.time; }
  $("#break-now").textContent = state.onBreak ? "End the break" : "Start a break now";
  $("#news-hint").textContent = state.emailReady ? "Emailed to you when it is ready." : "Saved here only. Email is not set up yet.";
  drawLaptop(); drawComputer();
  if (jobId) await drawJob();
}
let refreshing;
const refresh = () => (refreshing ??= load().finally(() => { refreshing = undefined; }));
async function load() {
  try { state = await (await fetch("/api/state")).json(); } catch { $("#ai").textContent = "The app is not running. Start it with: npm start"; return; }
  await draw();
  await drawDash();
}
function open(id, step) {
  jobId = id;
  const job = state.jobs.find((j) => j.id === id);
  const now = job?.steps.findIndex((s) => ["working", "failed"].includes(s.status)) ?? -1;
  stepIndex = step ?? (now >= 0 ? now : job?.running ? 0 : (job?.steps.length ?? 1) - 1);
  return draw();
}

document.addEventListener("click", attempt(async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.job) await openWork(d.job);
  else if (d.page) await openLaptop(d.page);
  else if (d.new) openJobDialog(undefined, d.new);
  else if (d.box) { pcBox = d.box; jobId = undefined; await draw(); }
  else if (d.read) { const [id, i] = d.read.split("/"); await openWork(id, Number(i)); }
  else if (d.fix) { const [id, i] = d.fix.split("/"); await post("/api/steps", { job: id, step: Number(i), action: "retry" }); }
  else if (d.copy) { await navigator.clipboard.writeText(d.copy); toast("Copied. Paste it to an AI helper."); }
  else if (d.solved) await post("/api/solved", { key: d.solved });
  else if (d.shelf) { shelfOpen = shelfOpen === d.shelf ? "" : d.shelf; drawLaptop(); }
  else if (d.book) await books.show(d.book);
  else if (b.id === "book-add" || b.id === "idea-add") books.add(shelfOpen, b.id === "idea-add" ? "idea" : "file", state.shelf.sections);
  else if ("topic" in d) { libTopic = d.topic; drawLaptop(); }
  else if (b.id === "lap-back") await openLaptop("board");
  else if (b.id === "pc-back") { jobId = undefined; await draw(); }
  else if (b.id === "pa-open") { closeCovers(); if (state.meeting) throw new Error("End the meeting first, then you can talk to them."); if (introAt >= 0) await everyoneToWork(); office?.goTo("mine"); office?.visit("pa"); startTalk("pa"); }
  else if (b.id === "pa-day") await sendWords("Please tell me about today.");
  else if (b.id === "pa-bugs") await sendWords("Are there any problems?");
  else if (b.id === "break-now") await post("/api/break", { now: !state.onBreak });
  else if (b.id === "day-now") { closeCovers(); await post("/api/daily", { tell: true }); }
  else if (b.id === "intro-next") introduce(introAt + 1);
  else if (b.id === "intro-skip" || b.id === "intro-work") await everyoneToWork();
  else if (d.step) await open(jobId, Number(d.step));
  else if (d.remove) { if (confirm("Remove this agent? Their finished work stays.")) await post("/api/agents/remove", { id: d.remove }); }
  else if ("close" in d) b.closest("dialog").close();
  else if (b.id === "add-agent") { $("#agent-form").reset(); $("#agent-form .error").textContent = ""; $("#agent-dialog").showModal(); }
  else if (b.id === "new-job") openJobDialog();
  else if (b.id === "news-now") await openWork((await post("/api/jobs", { kind: "news" })).id);
  else if (d.act === "approve") await post("/api/steps", { job: jobId, step: stepIndex, action: "approve" });
  else if (d.act === "light") await post("/api/steps", { job: jobId, step: stepIndex, action: "light" });
  else if (d.post) await onPost(Number(d.post), d.do);
  else if (d.chat) openChat(d.chat);
  else if (d.invite) invite(d.invite);
  else if (b.id === "round-next") { hush(); await post("/api/round", {}); }
  else if (b.id === "round-end") $("#meeting-toggle").click();
  else if (b.id === "meet-go") { $("#meet-dialog").close(); await startMeeting([...invited]); }
  else if (d.actWho) { actWho = d.actWho; drawLaptop(); }
  else if (d.deliver) { b.disabled = true; try { toast((await post("/api/deliver", { job: d.deliver })).text); } finally { b.disabled = false; } }
  else if (b.id === "chat-open") { if ($("#chat").hidden) openChat(state.agents.some((a) => a.team === hereRoom) ? hereRoom : undefined); else $("#chat").hidden = true; }
  else if (b.id === "chat-close") $("#chat").hidden = true;
  else if (d.whoIs) showPerson(d.whoIs);
  else if ("closePerson" in d) closePerson();
  else if (d.talkTo) { closePerson(); startTalk(d.talkTo); }
  else if (d.pcOf) { const [who, job, i] = d.pcOf.split("/"); closePerson(); await openComputer(who, state.jobs.find((j) => j.id === job), Number(i)); }
  else if (b.id === "talk-work") { const w = noticeFor(talkTo) ?? latestFor(talkTo); await openComputer(talkTo, w.job, w.i); }
  else if (b.id === "stop") isPaused() ? resume() : pause();
  else if (b.id === "keys-open") openKeys();
  else if (b.id === "concerns") { chatWaits.push("all"); chatWas = ""; drawChat(); try { await post("/api/concerns", {}); } finally { chatWaits.splice(chatWaits.indexOf("all"), 1); drawChat(); } }
  else if (b.id === "sit") sitOrStand();
  else if (b.id === "view") changeView();
  else if (b.id === "present-open") openPresent();
  else if (b.id === "talk-present") { const id = talkTo; endTalk(); openPresent(id); }
  else if (b.id === "talk-shake") await shake(talkTo);
  else if (b.id === "talk-task") openJobDialog(talkTo);
  else if (d.call) await callIn([d.call], true);
  else if (d.release) await callIn([d.release], false);
  else if (d.task) openJobDialog(d.task);
  else if (b.id === "call-all") await callIn(core().filter((a) => !office.isCalled(a.id)).map((a) => a.id), true);
  else if (b.id === "release-all") await callIn(state.agents.map((a) => a.id), false);
  else if (b.id === "slide-next") await goSlide(slideAt + 1);
  else if (b.id === "slide-back") await goSlide(slideAt - 1);
  else if (b.id === "slide-end") await endSlides();
  else if (d.allow) await allow([d.allow]);
  else if (b.id === "allow-all") await allow([...hands]);
  else if (b.id === "talk-praise") await praise(talkTo);
  else if (d.computer) await openComputer(d.computer);
  else if (d.pc) { const [id, i] = d.pc.split("/"); await open(id, Number(i)); }
  else if (b.id === "pc-talk") { const id = pcOf; closeCovers(); office?.visit(id); startTalk(id); }
  else if ("closeCover" in d) closeCovers();
  else if (d.room) { closeCovers(); if (slides.length) await endSlides(false); office?.goTo(d.room); }
  else if (b.id === "enter" || b.id === "enter-quick") {
    entered = true; $("#welcome").remove(); $("#me").hidden = !office;
    if (b.id === "enter" && office && !state.meeting) startIntro(); else { office?.goTo("entrance"); drawTalk(); }
  }
  else if (b.id === "board-open") await openLaptop();
  else if (b.id === "history-open") await openHistory();
  else if (b.id === "mute") { const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on); dress(b, on ? "silent" : "sound", on ? "Turn voices on" : "Mute voices"); setMuted(on); }
  else if (b.id === "meeting-toggle") {
    if (introAt >= 0) await everyoneToWork();
    if (!state.meeting) return openMeeting();
    endTalk(); await endSlides(false);
    const { id } = await post("/api/meeting", { action: "end" });
    if (id) toast("Meeting notes are being written. Find them on your laptop.");
  }
  else if (b.id === "talk-end") endTalk();
  else if (b.id === "proposal-yes") await acceptProposal();
  else if (b.id === "proposal-no") setProposal(null);
  else if (b.id === "mic") {
    if (!canListen) throw new Error("This browser has no voice input. Open the office in Google Chrome, or type instead.");
    b.classList.add("on"); dress(b, "mic", "Listening"); office?.youTalk(true);
    listen({ onText: (t) => { $("#talk").text.value = t; $("#subtitle").innerHTML = `<b>You:</b> ${esc(t)}`; }, onError: toast, onStop() { setTimeout(() => { if (introAt >= 0 && !speaking()) introduce(introAt); }, 500); office?.youTalk(false); b.classList.remove("on"); dress(b, "mic", "Speak"); }, onFinal: attempt(async (t) => { $("#talk").text.value = ""; await sendWords(t); }) });
  }
  else if (d.act === "retry") await post("/api/steps", { job: jobId, step: stepIndex, action: "retry" });
  else if (d.act === "email") { b.disabled = true; try { await post("/api/email", { job: jobId }); } finally { b.disabled = false; } }
  else if (d.act === "delete" && confirm("Delete this work and its files? This can't be undone.")) await post("/api/jobs/remove", { id: jobId });
}));
document.addEventListener("submit", attempt(async (e) => {
  if (e.target.id === "chat-form") { e.preventDefault(); const words = e.target.text.value.trim(); if (!words) return; e.target.text.value = ""; chatWas = ""; const to = chatRoom; chatWaits.push(to); setTimeout(refresh, 150); try { await post("/api/chat", { room: to, text: words }); } finally { chatWaits.splice(chatWaits.indexOf(to), 1); chatWas = ""; drawChat(); } return; }
  if (e.target.id === "talk") { e.preventDefault(); const words = e.target.text.value; e.target.text.value = ""; hold(false); return sendWords(words); }
  if (e.target.id !== "feedback") return;
  e.preventDefault();
  const area = $("textarea", e.target);
  await post("/api/steps", { job: jobId, step: stepIndex, action: "feedback", comment: area.value });
}));
$("#news").addEventListener("change", attempt(async () => {
  const f = $("#news");
  if (f.time.value) await post("/api/news", { enabled: f.enabled.checked, time: f.time.value, weekly: { enabled: f.weekly.checked, day: Number(f.day.value), topics: f.topics.value, sites: f.sites.value } });
  if (f.restTime.value) await post("/api/break", { enabled: f.rest.checked, time: f.restTime.value, minutes: Number(f.restMinutes.value) });
  if (f.dailyTime.value) await post("/api/daily", { enabled: f.daily.checked, time: f.dailyTime.value });
}));
$("#news").addEventListener("submit", (e) => e.preventDefault());
let searching;
$("#lib-q").addEventListener("input", (e) => { clearTimeout(searching); searching = setTimeout(attempt(async () => { libQuery = e.target.value.trim(); await loadLibrary(); drawLaptop(); }), 300); });

const books = createBooks({ post, attempt, onClose: () => office?.closeBook() });
const jobForm = $("#job-form");
function syncKind() {
  const kind = jobForm.kind.value;
  jobForm.querySelectorAll("[data-for]").forEach((el) => (el.hidden = !el.dataset.for.split(" ").includes(kind)));
  $("#file-label").textContent = { document: "The document (PDF)", research: "A paper of your own to include (PDF, optional)", paper: "The paper (PDF, .txt or .md)", resume: "Your resume (PDF, .txt or .md)", custom: "A file, if needed (PDF, .txt or .md)" }[kind] ?? "";
  const staff = state.agents.filter((a) => a.room === kind); $("#job-team").innerHTML = staff.length ? `<div class="relay">${staff.map((a, i) => `${i ? icon("next") : ""}<span>${face(a.id, 0, "small")}<b>${esc(a.name)}</b><small>${esc(a.title)}</small></span>`).join("")}</div>` : "";
}
function openJobDialog(who, kind) {
  const room = state.agents.find((a) => a.id === who)?.room;
  $("#job-kind").innerHTML = `<legend class="sr">Type of work</legend>${Object.entries(kinds).map(([k, [name]]) => `<label><input type="radio" name="kind" value="${k}"><span>${picture(k)}${name}</span></label>`).join("")}`;
  jobForm.reset(); jobForm.kind.value = kind ?? (room && room !== "library" ? room : who ? "custom" : "document"); if (room) who = undefined;
  $(".error", jobForm).textContent = "";
  $("#job-who").innerHTML = `<legend>Who should do it?</legend>${facePicker("agentId", who ?? core()[0].id)}`;
  jobForm.from.innerHTML = '<option value="">None</option>' + state.jobs.flatMap((j) => j.steps.filter((s) => ["done", "approved"].includes(s.status)).map((s) => `<option value="${esc(`${j.id}/${s.output}`)}">${esc(`${s.agentName}: ${s.output} (${j.title})`)}</option>`)).join("");
  syncKind();
  $("#job-dialog").showModal();
}
jobForm.addEventListener("change", syncKind);

function onSubmit(form, fn) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const button = $("[type=submit]", form), error = $(".error", form);
    button.disabled = true; error.textContent = "";
    try { await fn(); form.closest("dialog").close(); } catch (err) { error.textContent = err.message; } finally { button.disabled = false; }
  });
}
onSubmit(jobForm, async () => {
  const f = jobForm, kind = f.kind.value, picked = f.file.files[0];
  const file = picked && { name: picked.name, data: await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1] ?? ""); r.onerror = () => no(new Error("Could not read that file.")); r.readAsDataURL(picked); }) };
  const [job, output] = f.from.value.split("/");
  const { id } = await post("/api/jobs", { kind, file, pasted: f.pasted.value, jobText: f.jobText.value, instructions: kind === "research" ? f.topic.value : f.instructions.value, topics: f.topics.value, sites: f.sites.value, days: Number(f.days.value), agentId: f.agentId.value, from: kind === "custom" && job ? { job, output } : undefined });
  if (kind === "custom" && office?.isCalled(f.agentId.value)) { if (talkTo === f.agentId.value) endTalk(); office.call(f.agentId.value, false); } // back to the desk to start
  if (pcOf || !$("#laptop").hidden) await openWork(id); else toast("The work has started. You can watch it on their screens.");
});
onSubmit($("#present-form"), async () => {
  const f = $("#present-form"), who = f.who.value, [job, name] = f.from.value.split("/"), own = who === "me" && f.text.value.trim();
  if (!own && !job) throw new Error(who === "me" ? "Choose finished work, or write your own slides." : `${nameOf(who)} has no finished work to present yet.`);
  const text = own || await (await fetch(`/api/file?job=${job}&name=${name}`)).text();
  const made = toSlides(text, f.elements.title.value.trim());
  if (made.length < 2) throw new Error("There is nothing to show yet. Write at least one line.");
  if (!state.meeting) { endTalk(); await post("/api/meeting", { action: "start", ids: [...new Set([...core().map((a) => a.id), ...(who === "me" ? [] : [who])])] }); }
  for (const a of state.agents) office?.call(a.id, false);
  office?.present(null); slideAt = 0; slides = made; presenter = who === "me" ? null : who;
  if (presenter) void attempt(agentPresents)(presenter); else await goSlide(0);
});
$("#present-form").addEventListener("change", (e) => { if (e.target.name === "who") { syncPresent(); office?.present(e.target.value === "me" ? { title: "Ready to present", lines: [], count: "" } : null); } else if (e.target.name === "from") nameSlides(true); });
$("#present-dialog").addEventListener("close", () => { if (!slides.length) office?.present(null); });
onSubmit($("#agent-form"), () => { const f = $("#agent-form"); return post("/api/agents", { look: Number(f.look.value), name: f.elements.name.value, role: f.role.value, specialty: f.specialty.value }); });

const near = () => { const id = talkTo ?? nearId; if (!id) throw new Error("Walk closer to someone first."); return id; };
const press = (id) => () => $(id).click();
const shortcuts = {
  KeyC: () => sitOrStand(), KeyV: () => changeView(), KeyE: () => startTalk(near()), KeyH: () => shake(near()), KeyF: () => praise(near()),
  KeyI: () => showPerson(near()), KeyO: () => openComputer(near()), KeyG: press("#chat-open"), KeyL: press("#board-open"), KeyM: press("#meeting-toggle"),
  KeyK: press("#pa-open"), KeyJ: press("#history-open"), KeyP: () => openPresent(), KeyN: () => openJobDialog(talkTo && talkTo !== "pa" ? talkTo : undefined),
  KeyB: () => post("/api/break", { now: !state.onBreak }), KeyX: () => office?.nearDoor(), Space: () => office?.toArrow(),
};
function openKeys() { put($("#keys-list"), helpView()); $("#keys-dialog").showModal(); }
document.addEventListener("keydown", (e) => {
  if (e.code === "Escape" && e.target.closest?.("#talk, #chat-form")) e.target.blur(); // the keys work again
  else if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if ( $("dialog[open]") || e.ctrlKey || e.metaKey) return;
  if (slides.length && ["PageDown", "ArrowRight"].includes(e.code)) $("#slide-next").click();
  else if (slides.length && ["PageUp", "ArrowLeft"].includes(e.code)) $("#slide-back").click();
  else if (e.key === "?") openKeys();
  else if (e.altKey || e.repeat) return;
  else if (e.code === "KeyT" && !$("#talk").hidden) $("#mic").click();
  else if (e.code === "KeyZ") $("#stop").click();
  else if (e.code === "KeyU") $("#mute").click();
  else if (entered && introAt < 0 && shortcuts[e.code]) { e.preventDefault(); void attempt(shortcuts[e.code])(); }
  else if (entered && introAt < 0 && /^Digit[1-9]$/.test(e.code)) document.querySelector(`header [data-room="${roomKeys[e.code.slice(5) - 1]}"]`)?.click();
  else if (e.code === "Escape") { if (introAt >= 0) void everyoneToWork(); else if (personOf) closePerson(); else if (pcOf || !$("#laptop").hidden) closeCovers(); else if (!$("#chat").hidden) $("#chat").hidden = true; else if (talkTo) endTalk(); }
});
let nearId = null;
addEventListener("pointermove", (e) => { pointer = [e.clientX, e.clientY]; $("#tip").style.translate = `${Math.min(e.clientX + 16, innerWidth - 220)}px ${e.clientY + 18}px`; });
try {
  const { createOffice, portraits } = await import("./office.js");
  setTimeout(() => { try { faces = portraits(); shown = ""; } catch (e) { console.warn("No portraits", e); } }, 1500);
  office = createOffice($("#scene"), {
    onPerson: (id, head) => { if (entered) head ? startTalk(id) : showPerson(id); },
    onPraise: attempt(async (id) => { if (entered) await praise(id); }),
    onScreen: attempt(async (id) => { if (entered) await openComputer(id); }),
    onNear(id) { nearId = id; $("#hint").hidden = !entered || !id || introAt >= 0 || Boolean(talkTo) || state?.meeting; if (id) $("#hint").textContent = `E: talk to ${nameOf(id)}   H: shake hands`; },
    onPresent: () => { if (entered) openPresent(); },
    onLaptop: attempt(async () => { if (entered) await openLaptop(); }),
    onLibrary: attempt(async () => { if (entered) await openLaptop("library"); }),
    onBook: attempt(async (id) => { if (entered) await books.show(id); }),
    onAddBook: (section) => { if (entered) books.add(section, section === "ideas" ? "idea" : "file", state.shelf.sections); },
    onBoard: attempt(async (team) => { if (!entered) return; const job = state.jobs.find((j) => j.kind === team); if (job) await openWork(job.id); else openJobDialog(undefined, team); }),
    onNote: toast,
    onMove() { closePerson(); if (pcOf || !$("#laptop").hidden) closeCovers(); },
    onArrive(id) { drawRoom(); if (entered && hereRoom === "mine" && !talkTo && !state.meeting && state.agents.filter((a) => office.isCalled(a.id)).length === 1) startTalk(id); },
    onRoom(room) { hereRoom = room; if (talkTo && room !== "meeting" && office?.isGuest(talkTo)) endTalk(); for (const b of document.querySelectorAll("[data-room]")) b.setAttribute("aria-current", b.dataset.room === room); if (state) drawRoom(); if (state && entered && introAt < 0 && !talkTo && !state.meeting && state.colors[room]) void attempt(() => post("/api/enter", { room }))(); },
    onHover(key) { const [what, more = ""] = key.split(/:(.*)/s), t = $("#tip"), [name, label] = { enter: ["door", `Walk into ${esc(more)}`], leave: ["door", "Walk out"], sit: ["chair", "Sit"], up: ["walk", "Stand up"], present: ["screen", "Present"], computer: ["computer", "See their work"], laptop: ["laptop", "Open your laptop"], library: ["book", "Look through the library"], book: ["book", esc(more)], addbook: ["task", "Put a book here"], team: ["board", "See this room's work"], talk: ["people", "Who is this?"], head: ["heart", "Click: talk. Double-click: well done"] }[what] ?? []; t.hidden = !name || !entered; if (name) t.innerHTML = `${icon(name)}${label}`; },
  });
  window.office = office;
} catch (e) {
  console.error(e); tellCrash(String(e.message ?? e)); void refresh().then(() => openLaptop());
  toast("3D is not available in this browser, so only your laptop is shown.");
}
setTimeout(() => { if ($("#voice-note")) $("#voice-note").textContent = canListen && hasVoices() ? "Chrome sends your microphone audio to Google to turn it into text." : "Voices work best in Google Chrome. Here you can read and type instead."; }, 1200);

setInterval(() => { for (const c of document.querySelectorAll(".clock")) c.textContent = new Date().toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }, 1000);
// The laptop and the monitors open between the menu above and the buttons on both sides.
new ResizeObserver(() => document.documentElement.style.setProperty("--top", `${$("header").offsetHeight}px`)).observe($("header"));
new ResizeObserver(() => document.documentElement.style.setProperty("--right", `${$("#room").offsetWidth ? $("#room").offsetWidth + 28 : 20}px`)).observe($("#room"));
setInterval(async () => { if (page === "activity" && !$("#laptop").hidden) { await loadActivity().catch(() => {}); drawLaptop(); } }, 4000);
(async function loop() { await refresh(); setTimeout(loop, 1500); })();
