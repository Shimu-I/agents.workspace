// The pages on your laptop and on the monitors. Each function turns data into HTML and keeps no state.
import { icon } from "./icons.js";

export const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const sheet = (x, y, w, h, lines, extra = "") => `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="5" fill="#fff"/>${lines.map((n, i) => `<rect x="8" y="${10 + i * 9}" width="${n}" height="4" rx="2" fill="#c3cfd6"/>`).join("")}${extra}</g>`;
/** A small drawing for every type of work. */
const art = {
  document: ["#2f6d9b", `${sheet(18, 14, 46, 58, [24, 30, 26, 30])}<path d="M72 44h20m-7-7l7 7-7 7" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${sheet(100, 14, 46, 58, [20, 30, 30], '<circle cx="34" cy="48" r="9" fill="#2f8a57"/><path d="M30 48l3 3 5-6" stroke="#fff" stroke-width="2.500" fill="none"/>')}`],
  research: ["#2f7d5b", `${sheet(24, 18, 40, 52, [22, 26, 18])}${sheet(48, 10, 40, 52, [24, 20, 26])}<circle cx="106" cy="38" r="19" fill="#dff1e6" stroke="#fff" stroke-width="6"/><path d="M120 52l17 17" stroke="#fff" stroke-width="8" stroke-linecap="round"/>`],
  news: ["#b5642a", `<rect x="26" y="12" width="82" height="62" rx="5" fill="#fff"/><rect x="34" y="20" width="66" height="9" rx="2" fill="#b5642a"/><rect x="34" y="35" width="28" height="22" rx="3" fill="#f3cfae"/>${[35, 43, 51, 62].map((y, i) => `<rect x="${i === 3 ? 34 : 68}" y="${y}" width="${i === 3 ? 66 : 32}" height="4" rx="2" fill="#c3cfd6"/>`).join("")}<path d="M120 30a14 14 0 0 1 0 28M126 20a26 26 0 0 1 0 48" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`],
  paper: ["#a8483b", `<path d="M80 24c-14-10-32-10-48-6v50c16-4 34-4 48 6z" fill="#fff"/><path d="M80 24c14-10 32-10 48-6v50c-16-4-34-4-48 6z" fill="#fbeae6"/>${[32, 41, 50].map((y) => `<path d="M42 ${y}q14-3 28 2M90 ${y + 2}q14-5 28-2" stroke="#d9b0a8" stroke-width="3" fill="none"/>`).join("")}`],
  resume: ["#7a5a9a", `${sheet(48, 8, 58, 70, [], '<circle cx="18" cy="19" r="9" fill="#cdb9e0"/><path d="M6 38a12 11 0 0 1 24 0z" fill="#cdb9e0"/><rect x="34" y="14" width="17" height="4" rx="2" fill="#c3cfd6"/><rect x="34" y="23" width="13" height="4" rx="2" fill="#c3cfd6"/><rect x="8" y="46" width="42" height="4" rx="2" fill="#c3cfd6"/><rect x="8" y="55" width="34" height="4" rx="2" fill="#c3cfd6"/>')}<path d="M118 22l3 8 8 1-6 6 2 8-7-4-7 4 2-8-6-6 8-1z" fill="#ffd98a"/>`],
  custom: ["#4b6a86", `<rect x="30" y="14" width="76" height="46" rx="10" fill="#fff"/><path d="M46 58v14l16-14z" fill="#fff"/><path d="M44 30h46M44 42h30" stroke="#c3cfd6" stroke-width="5" stroke-linecap="round"/><path d="M104 66l26-34 9 7-26 34-12 4z" fill="#ffd98a"/>`],
};
export const kinds = {
  document: ["Documents", "Clean text, section summaries and a checked PDF"], research: ["Research", "Find papers and write a literature review"], news: ["News", "The latest stories, on AI or your own topics"],
  paper: ["Read a paper", "Explained in simple words"], resume: ["Check my resume", "Compared with a job"], custom: ["Something else", "Tell one person what to do"],
};
export const picture = (kind) => `<span class="art" style="background:${art[kind][0]}"><svg viewBox="0 0 164 88" aria-hidden="true">${art[kind][1]}</svg></span>`;

const ago = (at) => { const m = Math.round((Date.now() - Date.parse(at)) / 60000); return m < 1 ? "Just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" }); };
const lane = (j) => j.steps.some((s) => s.status === "failed") && !j.running ? "help" : j.running || j.steps.some((s) => ["working", "waiting"].includes(s.status)) ? "going" : j.steps.at(-1).status === "approved" ? "good" : "review";
const lanes = { going: ["In progress", "clock"], help: ["Needs your help", "warn"], review: ["Ready for you", "eye"], good: ["Approved", "star"] };

/** The people who work on a job, in order, joined by a line. The line fills as the work moves from desk to desk. */
export const chain = (job, { face, done }) => `<span class="chain">${job.steps.map((s, i) => `${i ? `<i class="${job.steps[i - 1].status === "done" || job.steps[i - 1].status === "approved" ? (s.status === "working" ? "moving" : "full") : ""}"></i>` : ""}${face(s.agentId, done(s), `small ${s.status}`)}`).join("")}</span>`;

export function boardView(state, help) {
  const groups = { going: [], help: [], review: [], good: [] }; for (const j of state.jobs) groups[lane(j)].push(j);
  const today = new Date().toDateString(), finished = state.jobs.filter((j) => j.steps.at(-1).doneAt && new Date(j.steps.at(-1).doneAt).toDateString() === today).length;
  const stat = (n, label, name, tone) => `<div class="stat ${tone}"><i>${icon(name)}</i><b>${n}</b><span>${label}</span></div>`;
  const card = (j) => { const p = help.doneJob(j), now = j.steps.find((s) => s.status === "working"), l = lane(j); return `<button class="ticket ${l}" data-job="${j.id}">${picture(j.kind)}<b>${esc(j.title)}</b>${chain(j, help)}<span class="progress"><i style="width:${p}%"></i></span><small>${esc(now ? now.progress || now.title : l === "help" ? j.steps.find((s) => s.status === "failed").error : `${kinds[j.kind][0]}, ${ago(j.steps.at(-1).doneAt ?? j.createdAt)}`)}</small></button>`; };
  return `<div class="stats">${stat(groups.going.length, "In progress", "clock", "blue")}${stat(groups.review.length, "Ready for you", "eye", "amber")}${stat(groups.help.length, "Need help", "warn", "red")}${stat(finished, "Finished today", "yes", "green")}</div>
    <h2>Give new work</h2><div class="tiles">${Object.entries(kinds).map(([k, [name, what]]) => `<button class="tile" data-new="${k}">${picture(k)}<b>${name}</b><small>${what}</small></button>`).join("")}</div>
    <div class="lanes">${Object.entries(lanes).map(([k, [name, ic]]) => `<section class="lane ${k}"><h2>${icon(ic)}${name}<span class="count">${groups[k].length}</span></h2>${groups[k].slice(0, 12).map(card).join("") || `<div class="nothing">${icon(k === "help" ? "yes" : "cup")}<small>${{ going: "Everyone is free", help: "No problems", review: "Nothing waits for you", good: "Nothing approved yet" }[k]}</small></div>`}</section>`).join("")}</div>`;
}

const typeColor = { PDF: "#a8483b", Text: "#4b6a86", Table: "#2f7d5b" };
export function libraryView(files, topic, query) {
  const topics = [...new Set(files.map((f) => f.topic))], show = topic ? files.filter((f) => f.topic === topic) : files, copies = files.filter((f) => f.copyOf).length;
  return `<div class="chips"><button data-topic="" aria-pressed="${!topic}">All <b>${files.length}</b></button>${topics.map((t) => `<button data-topic="${esc(t)}" aria-pressed="${t === topic}">${esc(t)} <b>${files.filter((f) => f.topic === t).length}</b></button>`).join("")}</div>
    ${copies ? `<p class="hint">${copies} ${copies === 1 ? "file is a copy" : "files are copies"} of another one. They are marked.</p>` : ""}
    <div class="books">${show.slice(0, 120).map((f) => `<article class="book"><span class="spine" style="background:${typeColor[f.type]}">${f.type}</span><div><b>${esc(f.title)}</b><small>${esc(f.from)}</small><small>${esc(f.by)}, ${ago(f.at)}${f.links ? `, ${f.links} source ${f.links === 1 ? "link" : "links"}` : ""}</small>${f.copyOf ? `<small class="copy">Copy of ${esc(f.copyOf)}</small>` : ""}${f.bit ? `<small class="bit">${esc(f.bit)}</small>` : ""}
      <span class="actions">${f.step === undefined ? "" : `<button data-read="${f.job}/${f.step}">Read</button>`}<a href="/api/file?job=${f.job}&name=${encodeURIComponent(f.name)}" target="_blank">Open file</a></span></div></article>`).join("") || `<p class="hint">${query ? "No document has these words." : "The shelves are empty. Finished work appears here by itself."}</p>`}</div>`;
}

export function problemsView(list, state, face) {
  const bad = list.filter((p) => p.level === "problem"), notes = list.filter((p) => p.level !== "problem");
  const card = (p) => `<article class="trouble ${p.level}"><i>${icon(p.where ? "code" : p.job ? "task" : "warn")}</i><div><b>${esc(p.title)}</b>${p.where ? `<code>${esc(p.where)}</code>` : ""}<p>${esc(p.detail)}</p><p class="fix">${icon("tool")}<span>${esc(p.fix)}</span></p>
    <span class="actions">${p.job ? `<button class="primary" data-fix="${p.job}/${p.step}">Try again</button><button data-read="${p.job}/${p.step}">Open the work</button>` : ""}<button data-copy="${esc([p.title, p.where, p.detail].filter(Boolean).join("\n"))}">Copy for an AI helper</button>${p.key.startsWith("crash") ? `<button data-solved="${esc(p.key)}">Solved</button>` : ""}</span></div></article>`;
  return `<div class="health ${bad.length ? "bad" : ""}">${face("pa", bad.length ? 40 : 100, `big ${bad.length ? "stuck" : ""}`)}<div><h2>${bad.length ? `${bad.length} ${bad.length === 1 ? "problem needs" : "problems need"} you` : "Everything works"}</h2><p>${esc(state.assistant.name)} checks the code, the AI model, the work and this page all the time.</p></div></div>${bad.map(card).join("")}${notes.length ? `<h2>Good to know</h2>${notes.map(card).join("")}` : ""}`;
}

/** The right side of a monitor: a checklist of today's work, and a calendar with a dot on every working day. */
export function dayCards(files) {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth(), same = (at) => at && new Date(at).toDateString() === now.toDateString();
  const today = files.filter((x) => x.step.status === "working" || same(x.step.doneAt) || (same(x.job.createdAt) && x.step.status !== "approved")).slice(0, 6), days = new Set(files.map((x) => new Date(x.step.doneAt ?? x.job.createdAt)).filter((d) => d.getMonth() === m && d.getFullYear() === y).map((d) => d.getDate()));
  const first = new Date(y, m, 1).getDay(), count = new Date(y, m + 1, 0).getDate();
  return `<section class="paperlet"><h3>Today</h3>${today.map((x) => `<p class="todo ${x.step.status}"><i>${["done", "approved"].includes(x.step.status) ? icon("yes") : ""}</i><span>${esc(x.step.title)}<small>${esc(x.job.title)}</small></span></p>`).join("") || '<p class="hint">No work today yet.</p>'}</section>
    <section class="paperlet"><h3>${now.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h3><div class="month">${["S", "M", "T", "W", "T", "F", "S"].map((d) => `<small>${d}</small>`).join("")}${"<span></span>".repeat(first)}${Array.from({ length: count }, (_, i) => `<span class="${i + 1 === now.getDate() ? "now-day" : ""} ${days.has(i + 1) ? "busy-day" : ""}">${i + 1}</span>`).join("")}</div></section>`;
}
export { ago };
