// The activity page on your laptop: a timeline of what you, each person and each team did.
import { icon } from "./icons.js";
import { esc } from "./views.js";
const looks = { started: ["turn", "#2f6d9b"], done: ["yes", "#1d7a3e"], approved: ["star", "#1d7a3e"], sentBack: ["retry", "#b06c00"], retry: ["retry", "#b06c00"], failed: ["warn", "#a8321f"], tooMuch: ["warn", "#b06c00"], appreciated: ["heart", "#c2477a"], sent: ["inbox", "#13707c"], gave: ["task", "#13707c"], talked: ["chat", "#13707c"], wrote: ["chat", "#13707c"], concern: ["bulb", "#b06c00"], meeting: ["people", "#6a4c93"], shook: ["shake", "#c2477a"], book: ["book", "#9a3b52"], break: ["cup", "#8a5a2b"], work: ["desk", "#2f6d9b"], schedule: ["clock", "#566766"], people: ["people", "#566766"], removed: ["close", "#566766"] };
const dayOf = (at) => new Date(at).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

export function activityView(state, acts, who, face, name) {
  const teams = Object.keys(state.colors), team = teams.includes(who) ? who : null, inTeam = new Set(state.agents.filter((a) => a.team === team).map((a) => a.id));
  const fits = (a) => who === "every" || (team ? inTeam.has(a.who) : a.who === who || (who !== "me" && a.who === "all")), show = acts.filter(fits).slice(-300).reverse(), today = new Date().toDateString(), now = acts.filter((a) => new Date(a.at).toDateString() === today);
  const count = (test) => now.filter(test).length, max = Math.max(1, ...state.agents.map((a) => count((x) => x.who === a.id)), count((x) => x.who === "me"));
  const person = (id, label, color) => { const n = count((x) => x.who === id); return `<button data-act-who="${esc(id)}" aria-pressed="${who === id}" style="--team:${color}">${face(id, 0, "tiny")}<b>${esc(label)}</b><span class="tally"><i style="width:${(n / max) * 100}%"></i></span><em>${n}</em></button>`; };
  const pick = `<button data-act-who="every" aria-pressed="${who === "every"}">All</button>${teams.map((t) => `<button data-act-who="${t}" aria-pressed="${who === t}" style="--team:${state.colors[t]}">${esc(state.chatRooms[t])}</button>`).join("")}`;
  let day = "";
  const lines = show.map((a) => {
    const d = dayOf(a.at), head = d === day ? "" : `<h3>${d === dayOf(new Date()) ? "Today" : esc(d)}</h3>`, [pic, color] = looks[a.kind] ?? ["clock", "#566766"], job = a.job && state.jobs.some((j) => j.id === a.job); day = d;
    const label = a.who === "me" ? "You" : a.who === "all" ? "Everyone" : name(a.who) || "Former agent";
    return `${head}<div class="act"><time>${new Date(a.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</time><i style="background:${color}">${icon(pic)}</i>${a.who === "all" ? "" : face(a.who, 0, "tiny")}<p><b>${esc(label)}</b> ${esc(a.text)}</p>${job ? `<button data-job="${esc(a.job)}">Open</button>` : ""}</div>`;
  }).join("");
  return `<div class="acts"><aside><h3>Today</h3>${person("me", "You", "#13707c")}${state.agents.map((a) => person(a.id, a.name, a.color)).join("")}</aside><div><div class="actpick">${pick}</div>${lines || `<div class="nothing">${icon("clock")}<small>Nothing recorded yet</small></div>`}</div></div>`;
}
