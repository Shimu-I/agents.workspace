import { canListen, hasVoices, hold, hush, listen, setMuted, speak } from "./voice.js";

const $ = (s, el = document) => el.querySelector(s);
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const roleNames = { researcher: "Researcher", reviewer: "Reviewer", planner: "Planner" };
let office, talkTo = null, proposal = null, heard = null, entered = false;
let state, jobId, stepIndex, shown = "";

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
  if (!w) return { live: false, title: "Ready for work", text: "Good day. I have no work yet. Give me something from the work board, or come and talk to me." };
  if (w.live) return { live: true, title: w.step.progress || w.step.title, text: w.step.draft || w.job.title };
  return { live: false, worried: w.step.status === "failed", title: w.step.output, text: `${stepState(w.step)}: ${w.job.title}. ${w.step.error ?? "Click this screen to open it."}` };
}
function drawTeam() {
  const rows = state.agents.map((a) => { const w = latestFor(a.id); return `<div class="mate"><button class="seat" data-agent="${esc(a.id)}">${esc(a.name)}, ${roleNames[a.role]}<small>${esc(w ? stepState(w.step) : "No work yet")}</small></button>${state.agents.length > 1 && !a.busy ? `<button class="remove" data-remove="${esc(a.id)}" aria-label="Remove ${esc(a.name)}">Remove</button>` : ""}</div>`; });
  if (state.agents.length < state.maxAgents) rows.push('<button id="add-agent">Add an agent</button>');
  const focused = document.activeElement?.dataset?.agent;
  if (put($("#team"), rows.join("")) && focused) $(`[data-agent="${CSS.escape(focused)}"]`)?.focus();
}

// ---- An agent's computer, full screen. It borrows the review panel from the work board. ----
let pcOf = null;
async function openComputer(id, job, i) {
  const w = job ? { job, i } : latestFor(id);
  pcOf = id; $("#dash").hidden = true; $("#computer").hidden = false; $("#computer main").append($("#job"));
  if (w) await open(w.job.id, w.i); else { jobId = undefined; await draw(); }
}
function closeCovers() { $("#dash").hidden = true; if (pcOf) { pcOf = null; $("#computer").hidden = true; $("#board main").append($("#job")); } }
function drawComputer() {
  if (!pcOf) return;
  if (!nameOf(pcOf)) return closeCovers();
  const files = state.jobs.flatMap((job) => job.steps.map((step, i) => ({ job, step, i })).filter((x) => x.step.agentId === pcOf)), live = files.find((x) => x.step.status === "working");
  $("#pc-name").textContent = `${nameOf(pcOf)}'s computer`;
  put($("#pc-face"), face(pcOf, live ? doneJob(live.job) : 0, live ? "working" : ""));
  $("#pc-talk").textContent = `Talk to ${nameOf(pcOf)}`;
  $("#pc-now").textContent = live ? `Working now: ${live.step.progress || live.step.title}, ${live.job.title}` : "Not working on anything right now";
  put($("#pc-files"), files.map((x) => `<button data-pc="${esc(`${x.job.id}/${x.i}`)}" aria-current="${x.job.id === jobId && x.i === stepIndex}"><i class="file ${x.job.kind} ${x.step.status}" aria-hidden="true">${{ paper: "PDF", resume: "CV", news: "AI", custom: "TXT" }[x.job.kind]}</i>${esc(x.step.title)}<small>${esc(x.job.title)}</small><small>${esc(stepState(x.step))}</small></button>`).join("") || '<p class="hint">No work here yet.</p>');
}

// ---- Faces and progress rings ----
let faces = [];
/** A face with a ring around it. "p" is how much is finished, from 0 to 100. */
function face(id, p, mood = "", key = "") {
  const a = state.agents.find((x) => x.id === id), src = a && faces[a.look];
  return `<span class="face ${mood}" style="--p:${p ?? 0}" ${key ? `data-ring="${key}"` : ""}>${src ? `<img src="${src}" alt="">` : `<b>${esc(a?.name[0] ?? "?")}</b>`}</span>`;
}
/** Real progress of one step: "Reading page 4 of 10" is 30 percent. */
function done(s) {
  if (["done", "approved"].includes(s.status)) return 100;
  const m = s.status === "working" && s.progress?.match(/(\d+) of (\d+)/);
  return m ? Math.round(((m[1] - 1) / m[2]) * 100) : 0;
}
const doneJob = (j) => Math.round(j.steps.reduce((sum, s) => sum + done(s), 0) / j.steps.length);
const icons = { done: "✓", approved: "★", appreciated: "♥", sentBack: "↺", tooMuch: "!", failed: "✕" };

// ---- Team dashboard ----
const nowNames = { working: "Working", waiting: "Waiting", slow: "Slow", stuck: "Stuck", needs: "Needs you", free: "Not working" };
const results = { done: "Finished", failed: "Failed", tooMuch: "Said it was too much", approved: "Approved by you", sentBack: "Sent back by you", appreciated: "Appreciated by you" };
const time = (s) => s === undefined ? "None yet" : s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
const when = (at) => new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
async function drawDash() {
  if ($("#dash").hidden || $("#dash details")?.open) return; // leave the numbers in peace while you read them
  const team = await (await fetch("/api/team")).json();
  $("#dash-since").textContent = team.since ? `Counted from real work since ${when(team.since)}` : "Numbers appear after the first finished task";
  const name = (id) => esc(nameOf(id)), top = (list) => Math.max(1, ...list);
  const bars = (title, value, label) => { const max = top(team.agents.map((a) => value(a) ?? 0)); return `<figure><figcaption>${title}</figcaption>${team.agents.map((a) => `<div class="bar" data-tip="${name(a.id)}: ${label(a)}">${face(a.id, 0, "tiny")}<i><u style="width:${((value(a) ?? 0) / max) * 100}%"></u></i><span>${label(a)}</span></div>`).join("")}</figure>`; };
  const maxDay = top(team.days.map((d) => d.finished)), dayName = (d) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { weekday: "short" });
  put($("#dash-body"), `<div class="cards">${team.agents.map((a) => {
      const live = latestFor(a.id), working = live?.live;
      return `<article class="card ${a.now.state}">${face(a.id, working ? doneJob(live.job) : 0, `big ${a.now.state}`)}
        <h3>${name(a.id)}</h3><span class="now ${a.now.state}">${nowNames[a.now.state]}</span>
        <p title="${esc(a.now.text)}">${esc(working ? `${live.step.progress || live.step.title}` : a.verdict)}</p>
        <div class="marks">${[["done", a.finished, "Finished"], ["approved", a.approved, "Approved"], ["appreciated", a.appreciated, "Well done"], ["sentBack", a.sentBack, "Sent back"], ["failed", a.failed, "Failed"]].map(([k, n, t]) => `<span class="mark ${k} ${n ? "" : "none"}" data-tip="${t}: ${n}"><i aria-hidden="true">${icons[k]}</i><b>${n}</b><small>${t}</small></span>`).join("")}</div>
        <button data-computer="${esc(a.id)}">Open computer</button></article>`;
    }).join("")}</div>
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
  $("#sit").textContent = office?.sitting ? "Stand up" : "Sit down";
}
function changeView() { $("#view").textContent = office?.toggleView() ? "Look through my eyes" : "See myself"; }

let slides = [], slideAt = 0;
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
  slideAt = Math.max(0, Math.min(slides.length - 1, i));
  const slide = slides[slideAt];
  $("#slides").hidden = false; $("#me").hidden = true;
  $("#slide-count").textContent = `Slide ${slideAt + 1} of ${slides.length}`;
  $("#slide-back").disabled = !slideAt; $("#slide-next").disabled = slideAt === slides.length - 1;
  office?.present({ ...slide, count: `${slideAt + 1} / ${slides.length}` });
  await post("/api/slide", { title: slide.title, text: slide.lines.join(" ") });
}
/** Afterwards, the team raises their hands with questions and comments. */
async function endSlides(ask = true) {
  if (!slides.length) return;
  slides = []; $("#slides").hidden = true; $("#me").hidden = false; office?.present(null);
  if (ask && state.meeting) await sendWords("That was my presentation. Do you have a question or a comment?");
}
function openPresent() {
  const f = $("#present-form"); f.reset(); $(".error", f).textContent = "";
  f.from.innerHTML = '<option value="">None</option>' + state.jobs.flatMap((j) => j.steps.filter((s) => ["done", "approved"].includes(s.status) && s.output.endsWith(".md")).map((s) => `<option value="${esc(`${j.id}/${s.output}`)}">${esc(`${s.title} (${j.title})`)}</option>`)).join("");
  $("#present-dialog").showModal();
}

// ---- Notifications: finished work, questions and problems that wait for you ----
let allNotices = false;
const hidden = new Set(JSON.parse(localStorage.getItem("hidden-notices") ?? "[]"));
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
function drawNotices() {
  const list = notices().filter((n) => !hidden.has(n.key)), box = $("#notices");
  box.hidden = !entered || !list.length;
  put(box, (allNotices ? list : list.slice(0, 1)).map((n, at) => {
    const here = `data-notice="${esc(n.key)}"`, name = esc(n.step.agentName ?? "Your team"), there = nameOf(n.step.agentId);
    const words = n.kind === "done" ? `finished ${esc(n.job.title.replace(/[.?!]+$/, ""))}. Ready for your review.` : `${n.kind === "question" ? "asks" : "has a problem"}: ${esc(n.step.error)}`;
    return `<div class="notice ${n.kind === "done" ? "" : "ask"}"><p><b>${name}</b> ${words}</p>
      ${n.kind === "question" ? `<button class="primary" ${here} data-do="light">Yes, do the lighter version</button>` : n.kind === "problem" ? `<button class="primary" ${here} data-do="retry">Retry</button>` : `<button class="primary" ${here} data-do="see">Review</button>`}
      ${there ? `<button ${here} data-do="visit">Talk to ${esc(there)}</button>` : ""}<button ${here} data-do="hide">Later</button>
      ${at === 0 && list.length > 1 ? `<button id="more-notices" aria-expanded="${allNotices}">${allNotices ? "Show less" : `${list.length - 1} more`}</button>` : ""}</div>`;
  }).join(""));
}
async function onNotice(key, what) {
  const n = notices().find((x) => x.key === key);
  if (!n) return;
  allNotices = false;
  if (what === "see") { if (nameOf(n.step.agentId)) await openComputer(n.step.agentId, n.job, n.i); else { openBoard(); await open(n.job.id, n.i); } }
  else if (what === "visit") { office?.visit(n.step.agentId); startTalk(n.step.agentId); }
  else if (what === "hide") { hidden.add(key); localStorage.setItem("hidden-notices", JSON.stringify([...hidden].slice(-200))); drawNotices(); }
  else await post("/api/steps", { job: n.job.id, step: n.i, action: what });
}

// ---- Talking ----
const nameOf = (id) => state.agents.find((a) => a.id === id)?.name ?? "";
function hearNew() {
  const latest = state.speech.at(-1)?.id ?? 0;
  if (heard === null || !entered) { heard = latest; return; }
  for (const line of state.speech.filter((l) => l.id > heard)) {
    // Nobody breaks into a meeting or your talk with someone else. The notification bar shows it instead.
    if (line.room === "notice" && (state.meeting || (talkTo && talkTo !== line.agentId))) continue;
    speak({
      text: line.text, isFemale: office?.isFemale(line.agentId) ?? true, look: state.agents.find((a) => a.id === line.agentId)?.look ?? 0,
      onStart() { office?.thinking(null); office?.talking(line.agentId, true); $("#subtitle").innerHTML = `<b>${esc(nameOf(line.agentId))}:</b> ${esc(line.text)}`; $("#hint").hidden = true; },
      onEnd() { office?.talking(line.agentId, false); $("#subtitle").textContent = ""; },
    });
  }
  heard = Math.max(heard, latest);
}
const hands = new Set();
function drawHands() {
  if (!state.meeting) hands.clear();
  for (const id of hands) if (!nameOf(id)) hands.delete(id);
  office?.hands(hands);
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
async function praise(id) { office?.cheer(id); $("#subtitle").innerHTML = "<b>You:</b> Well done! I appreciate your work."; await post("/api/appreciate", { agentId: id }); }
function startTalk(id) {
  if (state.meeting) return hands.has(id) ? void attempt(allow)([id]) : toast(`Ask something first, then ${nameOf(id)} can raise a hand.`); talkTo = id; office?.select(id); office?.look(id); drawTalk(); if (!canListen) $("#talk").text.focus(); }
$("#talk").text.addEventListener("input", (e) => hold(Boolean(e.target.value))); // typing is also your turn
function endTalk() { talkTo = null; $("#talk").text.value = ""; hold(false); office?.select(null); setProposal(null); drawTalk(); }
function drawTalk() {
  if (talkTo && !nameOf(talkTo)) talkTo = null;
  $("#talk").hidden = !entered || !(talkTo || state.meeting);
  $("#talk-to").textContent = talkTo ? `Talking to ${nameOf(talkTo)}` : "Talking to everyone";
  $("#talk-end").hidden = !talkTo;
  $("#talk-praise").hidden = !talkTo; drawHands();
  $("#talk-work").hidden = !talkTo || !latestFor(talkTo);
  $("#meeting-toggle").textContent = state.meeting ? "End the meeting" : "Call a meeting";
}
function setProposal(p) { proposal = p; $("#proposal").hidden = !p; if (p) $("#proposal p").textContent = p.redo ? `Should ${nameOf(p.agentId)} redo "${p.redo.title}" with this feedback? "${p.instructions}"` : `Should ${nameOf(p.agentId)} start this? "${p.instructions}"`; }
async function acceptProposal() { const p = proposal; setProposal(null); if (p.redo) return void (await post("/api/steps", { job: p.redo.job, step: p.redo.step, action: "feedback", comment: p.instructions })); await post("/api/jobs", { kind: p.kind, agentId: p.agentId, instructions: p.instructions }); }
let turnId = 0;
async function sendWords(words) {
  if (!words.trim()) return;
  hush();
  const yes = /^(yes|yeah|yep|ok|okay|sure|go ahead|please do|start)\b/i.test(words.trim()), about = talkTo ? noticeFor(talkTo) : undefined;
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
function openBoard(on = true) { $("#board").hidden = !on; }

async function drawJob() {
  const job = state.jobs.find((j) => j.id === jobId);
  const box = $("#job");
  if (!job) {
    shown = "";
    put(box, "<h2>No work open</h2><p>Give your agents a paper, a resume or any text, or make today's news report. Their results appear here for you to review.</p>");
    return;
  }
  const step = job.steps[stepIndex] ?? job.steps[0];
  const { draft, progress, ...stable } = step;
  const key = JSON.stringify([job.id, stepIndex, stable, job.running, job.email, state.emailReady, job.steps.map((s) => s.status)]);
  if (key !== shown) {
    shown = key;
    const finished = ["done", "approved"].includes(step.status);
    const isReport = step.output === "report.md" && finished;
    const fileUrl = (name) => `/api/file?job=${job.id}&name=${name}`;
    const body = finished && !isReport ? await (await fetch(fileUrl(step.output))).text() : "";
    if (shown !== key) return;
    const typed = $("#feedback textarea")?.value ?? "";
    box.dataset.html = "";
    box.innerHTML = `<div class="jobhead"><h2>${esc(job.title)}</h2>${job.running ? "" : `<button data-act="delete">Delete</button>`}</div>
      ${job.email ? `<p class="note">${esc(job.email)}</p>` : ""}
      <div class="steps">${job.steps.map((s, i) => `<button data-step="${i}" class="${s.status}" aria-pressed="${s === step}">${face(s.agentId, done(s), s.status, `s${i}`)}<b>${esc(s.title)}</b><small>${esc(s.agentName ? `${s.agentName}: ` : "")}<span data-state="${i}">${esc(stepState(s))}</span></small></button>`).join("")}</div>
      ${step.notes.map((n) => `<p class="note">${esc(n)}</p>`).join("")}
      ${step.error ? `<p class="error">${esc(step.error)}</p><p class="actions">${step.tooMuch ? `<button data-act="light" class="primary">Yes, do the lighter version</button>` : `<button data-act="retry" class="primary">Retry</button>`}</p>` : ""}
      ${isReport ? `<div class="actions" style="margin-bottom:12px"><a href="${fileUrl("report.pdf")}" target="_blank">Open the PDF</a><a href="${fileUrl("report.md")}" target="_blank">Open the text version</a></div><iframe src="${fileUrl("report.pdf")}" title="News report"></iframe>` : ""}
      ${body ? `<div class="doc">${markdown(body)}</div>` : ""}
      ${step.status === "working" ? `<p class="draft"></p>` : ""}
      ${finished && !job.running ? `<form id="feedback">
        ${step.automatic ? "" : `<label>Your feedback<textarea rows="3" placeholder="Make it shorter and explain the method more"></textarea></label>`}
        <div class="actions">${step.automatic ? "" : `<button class="primary">Send back with feedback</button>`}
        ${step.status === "done" ? `<button type="button" data-act="approve">Approve</button>` : ""}
        ${isReport ? `<button type="button" data-act="email">Email it to me</button>` : ""}</div>
        ${stepIndex < job.steps.length - 1 && !step.automatic ? `<p class="hint">Sending it back also updates the steps after it.</p>` : ""}</form>` : ""}`;
    const area = $("#feedback textarea");
    if (area && box.dataset.for === `${job.id}/${stepIndex}`) area.value = typed;
    box.dataset.for = `${job.id}/${stepIndex}`;
  }
  job.steps.forEach((s, i) => { const el = $(`[data-state="${i}"]`); if (el) el.textContent = stepState(s); $(`#job [data-ring="s${i}"]`)?.style.setProperty("--p", done(s)); });
  if ($(".draft")) $(".draft").textContent = draft || "Working on it. Local AI models can take a few minutes.";
}

async function draw() {
  $("#ai").textContent = `AI: ${state.ai.model} (${state.ai.provider === "claude" ? "Claude, online" : "on this computer"})`;
  office?.update(state, screenFor);
  $("#sit").textContent = office?.sitting ? "Stand up" : "Sit down";
  drawTeam(); drawTalk(); drawNotices(); hearNew();
  put($("#jobs"), state.jobs.map((j) => `<button data-job="${j.id}" aria-current="${j.id === jobId}">${esc(j.title)}<small>${esc(jobState(j))}</small></button>`).join("") || '<p class="hint">Nothing here yet.</p>');
  const news = $("#news");
  if (!news.contains(document.activeElement)) { news.enabled.checked = state.news.enabled; news.time.value = state.news.time; }
  $("#news-hint").textContent = state.emailReady ? "Emailed to you when it is ready." : "Saved here only. Email is not set up yet.";
  drawComputer();
  await drawJob();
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
  if (d.job) await open(d.job);
  else if (d.step) await open(jobId, Number(d.step));
  else if (d.agent) await openComputer(d.agent);
  else if (d.remove) { if (confirm("Remove this agent? Their finished work stays.")) await post("/api/agents/remove", { id: d.remove }); }
  else if ("close" in d) b.closest("dialog").close();
  else if (b.id === "add-agent") { $("#agent-form").reset(); $("#agent-form .error").textContent = ""; $("#agent-dialog").showModal(); }
  else if (b.id === "new-job") openJobDialog();
  else if (b.id === "news-now") await open((await post("/api/jobs", { kind: "news" })).id);
  else if (d.act === "approve") await post("/api/steps", { job: jobId, step: stepIndex, action: "approve" });
  else if (d.act === "light") await post("/api/steps", { job: jobId, step: stepIndex, action: "light" });
  else if (d.notice) await onNotice(d.notice, d.do);
  else if (b.id === "more-notices") { allNotices = !allNotices; drawNotices(); }
  else if (b.id === "talk-work") { const w = noticeFor(talkTo) ?? latestFor(talkTo); await openComputer(talkTo, w.job, w.i); }
  else if (b.id === "sit") sitOrStand();
  else if (b.id === "view") changeView();
  else if (b.id === "present-open") openPresent();
  else if (b.id === "slide-next") await goSlide(slideAt + 1);
  else if (b.id === "slide-back") await goSlide(slideAt - 1);
  else if (b.id === "slide-end") await endSlides();
  else if (d.allow) await allow([d.allow]);
  else if (b.id === "allow-all") await allow([...hands]);
  else if (b.id === "talk-praise") await praise(talkTo);
  else if (d.computer) await openComputer(d.computer);
  else if (d.pc) { const [id, i] = d.pc.split("/"); await open(id, Number(i)); }
  else if (b.id === "pc-talk") { const id = pcOf; closeCovers(); openBoard(false); office?.visit(id); startTalk(id); }
  else if (b.id === "dash-open") { $("#dash").hidden = false; await drawDash(); }
  else if ("closeCover" in d) closeCovers();
  else if (d.room) { if (slides.length) await endSlides(false); office?.goTo(d.room); }
  else if (b.id === "enter") { entered = true; $("#welcome").remove(); $("#me").hidden = !office; office?.goTo("entrance"); drawTalk(); drawNotices(); speak({ text: "Good day, and welcome to the office.", isFemale: true, look: 0, onStart() { $("#subtitle").textContent = "Good day, and welcome to the office."; }, onEnd() { $("#subtitle").textContent = ""; } }); }
  else if (b.id === "board-open") openBoard();
  else if (b.id === "history-open") await openHistory();
  else if (b.id === "board-close") openBoard(false);
  else if (b.id === "mute") { const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on); b.textContent = on ? "Turn voices on" : "Mute voices"; setMuted(on); }
  else if (b.id === "meeting-toggle") {
    const starting = !state.meeting; endTalk(); await endSlides(false);
    const { id } = await post("/api/meeting", { action: starting ? "start" : "end" });
    if (starting) office?.goTo("meeting"); else if (id) toast("Meeting notes are being written. Find them on the work board.");
  }
  else if (b.id === "talk-end") endTalk();
  else if (b.id === "proposal-yes") await acceptProposal();
  else if (b.id === "proposal-no") setProposal(null);
  else if (b.id === "mic") {
    if (!canListen) throw new Error("This browser has no voice input. Open the office in Google Chrome, or type instead.");
    b.classList.add("on"); b.textContent = "Listening"; office?.youTalk(true);
    listen({ onText: (t) => { $("#talk").text.value = t; $("#subtitle").innerHTML = `<b>You:</b> ${esc(t)}`; }, onError: toast, onStop() { office?.youTalk(false); b.classList.remove("on"); b.textContent = "Speak"; }, onFinal: attempt(async (t) => { $("#talk").text.value = ""; await sendWords(t); }) });
  }
  else if (d.act === "retry") await post("/api/steps", { job: jobId, step: stepIndex, action: "retry" });
  else if (d.act === "email") { b.disabled = true; try { await post("/api/email", { job: jobId }); } finally { b.disabled = false; } }
  else if (d.act === "delete" && confirm("Delete this work and its files? This can't be undone.")) await post("/api/jobs/remove", { id: jobId });
}));
document.addEventListener("submit", attempt(async (e) => {
  if (e.target.id === "talk") { e.preventDefault(); const words = e.target.text.value; e.target.text.value = ""; hold(false); return sendWords(words); }
  if (e.target.id !== "feedback") return;
  e.preventDefault();
  const area = $("textarea", e.target);
  await post("/api/steps", { job: jobId, step: stepIndex, action: "feedback", comment: area.value });
}));
$("#news").addEventListener("change", attempt(async () => {
  const f = $("#news");
  if (f.time.value) await post("/api/news", { enabled: f.enabled.checked, time: f.time.value });
}));
$("#news").addEventListener("submit", (e) => e.preventDefault());

const jobForm = $("#job-form");
function syncKind() {
  const kind = jobForm.kind.value;
  jobForm.querySelectorAll("[data-for]").forEach((el) => (el.hidden = el.dataset.for !== kind));
  $("#file-label").textContent = { paper: "The paper (PDF, .txt or .md)", resume: "Your resume (PDF, .txt or .md)", custom: "A file, if needed (PDF, .txt or .md)" }[kind];
}
function openJobDialog() {
  jobForm.reset();
  $(".error", jobForm).textContent = "";
  jobForm.agentId.innerHTML = state.agents.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}, ${roleNames[a.role]}</option>`).join("");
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
  const { id } = await post("/api/jobs", { kind, file, pasted: f.pasted.value, jobText: f.jobText.value, instructions: f.instructions.value, agentId: f.agentId.value, from: kind === "custom" && job ? { job, output } : undefined });
  await open(id);
});
onSubmit($("#present-form"), async () => {
  const f = $("#present-form"), [job, name] = f.from.value.split("/"), own = f.text.value.trim();
  if (!own && !job) throw new Error("Choose finished work, or write your own slides.");
  const text = own || await (await fetch(`/api/file?job=${job}&name=${name}`)).text();
  const made = toSlides(text, f.title.value.trim());
  if (made.length < 2) throw new Error("There is nothing to show yet. Write at least one line.");
  if (!state.meeting) { endTalk(); await post("/api/meeting", { action: "start" }); }
  slides = made; await goSlide(0);
});
$("#present-form").from.addEventListener("change", (e) => { const f = $("#present-form"); if (!f.title.value && e.target.value) f.title.value = e.target.selectedOptions[0].textContent.replace(/^.*?\(|\)$/g, ""); });
onSubmit($("#agent-form"), () => { const f = $("#agent-form"); return post("/api/agents", { look: Number(f.look.value), name: f.elements.name.value, role: f.role.value, specialty: f.specialty.value }); });

document.addEventListener("keydown", (e) => {
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $("dialog[open]") || e.ctrlKey || e.metaKey) return;
  if (slides.length && ["PageDown", "ArrowRight"].includes(e.code)) $("#slide-next").click();
  else if (slides.length && ["PageUp", "ArrowLeft"].includes(e.code)) $("#slide-back").click();
  else if (e.code === "KeyC") sitOrStand();
  else if (e.code === "KeyV") changeView();
  else if (e.code === "KeyE" && nearId) startTalk(nearId);
  else if (e.code === "KeyT" && !$("#talk").hidden) $("#mic").click();
  else if (e.code === "Escape") { if (pcOf || !$("#dash").hidden) closeCovers(); else if (!$("#board").hidden) openBoard(false); else if (talkTo) endTalk(); }
});
let nearId = null;
try {
  const { createOffice, portraits } = await import("./office.js");
  setTimeout(() => { try { faces = portraits(); shown = ""; } catch (e) { console.warn("No portraits", e); } }, 1500);
  office = createOffice($("#scene"), {
    onPerson: (id) => entered && startTalk(id),
    onPraise: attempt(async (id) => { if (entered) await praise(id); }),
    onScreen: attempt(async (id) => { if (entered) await openComputer(id); }),
    onNear(id) { nearId = id; $("#hint").hidden = !entered || !id || Boolean(talkTo) || state?.meeting; if (id) $("#hint").textContent = `Press E to talk to ${nameOf(id)}`; },
  });
  window.office = office;
} catch (e) {
  console.error(e); openBoard();
  toast("3D is not available in this browser, so only the work board is shown.");
}
setTimeout(() => { if ($("#voice-note")) $("#voice-note").textContent = canListen && hasVoices() ? "Chrome sends your microphone audio to Google to turn it into text." : "Voices work best in Google Chrome. Here you can read and type instead."; }, 1200);

(async function loop() { await refresh(); setTimeout(loop, 1500); })();
