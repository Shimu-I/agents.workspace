// Your private library on screen: the four shelves, the open book, and the form to add a book or an idea.
import { icon } from "./icons.js";
import { ago, esc } from "./views.js";

const $ = (q, el = document) => el.querySelector(q);
export const shelfLook = { knowledge: ["#2f6d9b", "book"], past: ["#7a5a9a", "history"], plans: ["#2f7d5b", "calendar"], ideas: ["#b5642a", "bulb"] };
/** Book colours, the same on the shelf and on the screen. */
export const bookColor = (id) => ["#8c3b3b", "#2f6d9b", "#2f7d5b", "#b5642a", "#5b4a8a", "#1f5f66", "#a3812f", "#44546a"][parseInt(id.slice(0, 6), 16) % 8];

/** The four shelves in the laptop. */
export function shelvesView(shelf, open, query) {
  const want = query.toLowerCase(), show = shelf.books.filter((b) => (!open || b.section === open) && (!want || `${b.title} ${b.about ?? ""}`.toLowerCase().includes(want)));
  return `<div class="shelfbar">${shelf.sections.map((s) => { const n = shelf.books.filter((b) => b.section === s.id).length, [color, ic] = shelfLook[s.id]; return `<button data-shelf="${s.id}" aria-pressed="${open === s.id}" style="--c:${color}"><i>${icon(ic)}</i><b>${esc(s.name)}</b><small>${n} ${n === 1 ? "book" : "books"}</small></button>`; }).join("")}</div>
    <div class="row"><button class="primary" id="book-add">${icon("task")}Add a book</button><button id="idea-add">${icon("bulb")}Write an idea</button></div>
    <div class="standing">${show.slice(0, 60).map((b) => `<button class="vol" data-book="${b.id}" style="--c:${bookColor(b.id)}"><b>${esc(b.title)}</b><small>${b.state === "ready" ? esc(b.type) : { reading: "Rose is reading it", new: "New", error: "Can't be read" }[b.state]}</small></button>`).join("") || `<p class="hint">${want ? "No book has this name." : "This shelf is empty. Add a book, or put files in the library folder."}</p>`}</div>
    <p class="hint">Your files stay in <code>${esc(shelf.folder)}</code>. Git never uploads them.</p>`;
}

export function createBooks({ post, attempt, onClose, onMore }) {
  let id = "", book, at = 0, timer, drawn = "";
  const box = $("#book");
  const list = (title, ic, points) => points?.length ? `<h3>${icon(ic)}${title}</h3><ul>${points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : "";
  const rose = (words) => `<div class="rose"><span></span><p>${esc(words)}</p></div>`;
  /** Pages in order: the summary first, then two parts at a time. */
  function pages() {
    const b = book, c = b.card, out = [];
    const cover = `<p class="chip" style="background:${bookColor(b.id)}">${esc(b.section)}</p><h2>${esc(b.title)}</h2><small>${esc(b.type)}${b.pages ? `, ${b.pages} pages` : ""}${b.words > 1 ? `, ${b.words.toLocaleString("en-US")} words` : ""}, ${ago(b.at)}</small>`;
    if (b.error) out.push([`${cover}<p class="error">${esc(b.error)}</p>`, `<h3>${icon("tool")}What you can do</h3><ul><li>Open the original and check it.</li><li>Add a version with real text, not photos of pages.</li></ul>`]);
    else if (!c) out.push([`${cover}${rose(b.state === "reading" ? "I am reading this book for you now." : "I have not read this book yet. It is next in line.")}`, `<h3>${icon("eye")}How it starts</h3><p class="excerpt">${esc(b.start ?? "")}</p>`]);
    else out.push([`${cover}<p class="about">${esc(c.about)}</p>${list("What is inside", "file", c.contains)}`, `${list("What we can learn from it", "bulb", c.learn)}${c.share < 100 ? `<p class="hint">This is a long text. The summary uses the start, the middle and the end, about ${c.share}% of it.</p>` : ""}`]);
    const m = b.more ?? []; for (let i = 0; i < m.length; i += 2) out.push([m[i], m[i + 1]].map((p) => p ? list(p.title, "book", p.points).replace("<h3>", "<h3>").replace(/<h3>.*?<\/h3>/s, `<h3>${esc(p.title)}</h3>`) : ""));
    return out;
  }
  function draw(turn) {
    const all = pages(); at = Math.min(at, all.length - 1);
    const busy = book.state === "reading" && book.what && book.card, foot = !book.error && book.card && !book.more ? `<button class="primary" id="book-more">${icon("eye")}Tell me more</button>` : "";
    const html = `<div class="leaf left">${all[at][0]}</div><div class="leaf right">${all[at][1]}</div>`, key = `${id} ${at} ${html}`;
    if (key !== drawn) { drawn = key; const el = $(".spread", box); el.innerHTML = html; if (turn) { el.classList.remove("turn-next", "turn-back"); void el.offsetWidth; el.classList.add(turn); } }
    $(".bookfoot", box).innerHTML = `<button id="book-prev" ${at ? "" : "disabled"} aria-label="Page back">${icon("back")}</button><span>${at + 1} of ${all.length}</span><button id="book-next" ${at < all.length - 1 ? "" : "disabled"} aria-label="Next page">${icon("next")}</button>${busy ? `<span class="hint" aria-live="polite">${esc(book.what)}</span>` : foot}<a href="/api/bookfile?id=${id}" target="_blank">Open the original</a><button id="book-close">${icon("leave")}Put it back</button>`;
  }
  async function load() {
    clearTimeout(timer); const mine = id, res = await fetch(`/api/book?id=${mine}`), data = await res.json(); if (mine !== id) return;
    if (!res.ok) { close(); throw new Error(data.error); }
    book = data; draw();
    if (!book.error && (!book.card || book.state === "reading")) timer = setTimeout(attempt(load), 1800);
  }
  const close = () => { clearTimeout(timer); if (box.hidden) return; id = ""; box.hidden = true; onClose(); };
  const go = (n) => { const next = Math.max(0, Math.min(pages().length - 1, at + n)); if (next === at) return; at = next; draw(n > 0 ? "turn-next" : "turn-back"); };
  box.addEventListener("click", attempt(async (e) => {
    const b = e.target.closest("button"); if (e.target === box) return close(); if (!b) return;
    if (b.id === "book-close") close(); else if (b.id === "book-next") go(1); else if (b.id === "book-prev") go(-1);
    else if (b.id === "book-more") { b.disabled = true; onMore?.(); await post("/api/read", { id, more: true }); await load(); }
  }));
  addEventListener("keydown", (e) => { if (box.hidden) return; if (e.code === "Escape") close(); else if (e.code === "ArrowRight") go(1); else if (e.code === "ArrowLeft") go(-1); else return; e.stopImmediatePropagation(); e.preventDefault(); }, true);

  const form = $("#book-form"), idea = () => form.kind.value === "idea", sync = () => { for (const el of form.querySelectorAll("[data-kind]")) el.hidden = el.dataset.kind !== form.kind.value; $("h2", form).textContent = idea() ? "Write an idea" : "Add a book"; };
  form.addEventListener("change", sync);
  form.addEventListener("submit", async (e) => {
    e.preventDefault(); const error = $(".error", form), button = $("[type=submit]", form); error.textContent = ""; button.disabled = true;
    try {
      const f = form.file.files[0]; if (!idea() && !f) throw new Error("Choose a file first.");
      const data = f && !idea() && await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1] ?? ""); r.onerror = () => no(new Error("Could not read that file.")); r.readAsDataURL(f); });
      const { id: made } = await post("/api/books", idea() ? { section: form.section.value, title: form.elements.title.value, idea: form.idea.value } : { section: form.section.value, file: { name: f.name, data } });
      $("#book-dialog").close(); await show(made);
    } catch (err) { error.textContent = err.message; } finally { button.disabled = false; }
  });
  async function show(next) { id = next; at = 0; drawn = ""; box.hidden = false; $(".spread", box).innerHTML = ""; await load(); if (book && id === next && !book.card && !book.error) await post("/api/read", { id }); }
  return { show, close, get open() { return !box.hidden; }, add(section, kind, sections) { form.reset(); form.section.innerHTML = sections.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join(""); form.section.value = section || (kind === "idea" ? "ideas" : "knowledge"); form.kind.value = kind; $(".error", form).textContent = ""; sync(); $("#book-dialog").showModal(); } };
}
