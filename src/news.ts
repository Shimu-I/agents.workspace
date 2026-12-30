import dns from "node:dns/promises";
import net from "node:net";
import { XMLParser } from "fast-xml-parser";
import type { Desk } from "./engine.ts";
import { state } from "./store.ts";
import { renderPdf } from "./report.ts";

export interface Story {
  title: string; url: string; source: string; date: string; topic: string;
  text: string; what?: string; why?: string;
}
export interface Report { title?: string; date: string; intro: string; stories: Story[] }

const gnews = (q: string) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`;
/** To add a source, add a line here. "max" stops one source from filling the list. */
const feeds = [
  { source: "OpenAI", url: "https://openai.com/news/rss.xml", max: 5 },
  { source: "Google DeepMind", url: "https://deepmind.google/blog/rss.xml", max: 4 },
  { source: "Hugging Face", url: "https://huggingface.co/blog/feed.xml", max: 4 },
  { source: "TechCrunch", url: "https://techcrunch.com/category/artificial-intelligence/feed/", max: 5 },
  { source: "Ars Technica", url: "https://arstechnica.com/ai/feed/", max: 4 },
  { source: "MIT Technology Review", url: "https://www.technologyreview.com/topic/artificial-intelligence/feed", max: 3 },
  { source: "arXiv", url: "https://rss.arxiv.org/rss/cs.LG", max: 5, only: /transformer|language model|\bLLMs?\b|attention|deep learning/i },
  { source: "Google News", url: gnews("Anthropic Claude AI when:2d"), max: 2, only: /anthropic|claude/i },
];
const hackerNews = ["Anthropic", "OpenAI", "LLM"];
const maxStories = 8;
/** At most this many stories per topic, so one topic can't fill the report. */
const topicMax: Record<string, number> = { Anthropic: 3, OpenAI: 3, Research: 2, "AI industry": 3 };

const parser = new XMLParser({ ignoreAttributes: false, processEntities: false });
const list = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
const str = (x: any): string => (typeof x === "object" && x ? String(x["#text"] ?? "") : String(x ?? ""));
const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", mdash: "—", ndash: "–", hellip: "…" };
const decode = (s: string) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (all, e: string) => {
  if (e[0] !== "#") return named[e.toLowerCase()] ?? all;
  const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
});
const clean = (html: string) => decode(decode(html).replace(/<(script|style|nav|header|footer)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

function topicOf(title: string, source: string) {
  if (source === "Anthropic" || /anthropic|\bclaude\b/i.test(title)) return "Anthropic";
  if (source === "OpenAI" || /openai|chatgpt|\bgpt/i.test(title)) return "OpenAI";
  if (source === "arXiv") return "Research";
  return "AI industry";
}

async function get(url: string, retry = true): Promise<Response> {
  const res = await fetch(url, { signal: AbortSignal.timeout(25_000), headers: { "user-agent": "Mozilla/5.0 (compatible; feed-reader)" } });
  if (retry && (res.status === 429 || res.status >= 500)) {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    return get(url, false);
  }
  if (!res.ok) throw new Error(`status ${res.status}`);
  return res;
}

async function readFeed(feed: (typeof feeds)[number]): Promise<Story[]> {
  const xml = parser.parse(await (await get(feed.url)).text());
  const items: any[] = list(xml.rss?.channel?.item ?? xml.feed?.entry);
  return items.map((it) => {
    const rawLink = typeof it.link === "string" ? it.link : list<any>(it.link)[0]?.["@_href"];
    let title = clean(str(it.title));
    let source = feed.source;
    if (feed.url.includes("news.google.com")) {
      source = clean(str(it.source)) || source;
      title = title.replace(/ - [^-]+$/, "");
    }
    // Google News puts only the headline in its description, so it counts as no text.
    const text = feed.url.includes("news.google.com") ? "" : clean(str(it.description ?? it.summary));
    return { title, url: decode(str(rawLink)).trim(), source, date: str(it.pubDate ?? it.published ?? it.updated), topic: topicOf(title, feed.source), text: text.slice(0, 2500) };
  }).filter((s) => !feed.only || feed.only.test(s.title));
}

async function readHackerNews(query: string): Promise<Story[]> {
  const since = Math.floor(Date.now() / 1000) - 2 * 86400;
  const res = await get(`https://hn.algolia.com/api/v1/search_by_date?tags=story&query=${query}&numericFilters=${encodeURIComponent(`points>40,created_at_i>${since}`)}`);
  const { hits } = (await res.json()) as { hits: { title: string; url?: string; created_at: string }[] };
  const stories = hits.filter((h) => h.url && /\bAI\b|\bLLMs?\b|GPT|Claude|Anthropic|OpenAI|Gemini|DeepMind|transformer|neural|machine learning|language model/i.test(h.title)).map((h) => ({ title: h.title, url: h.url!, source: new URL(h.url!).hostname.replace(/^www\./, ""), date: h.created_at, topic: topicOf(h.title, ""), text: "" }));
  // These links can go to any site, so keep only real articles, not jokes, videos or tools.
  const checked = await Promise.all(stories.slice(0, 8).map(async (s) => ({ ...s, text: await articleText(s.url).catch(() => "") })));
  return checked.filter((s) => s.text.length > 800);
}

/** Anthropic has no news feed. Its site listing shows edit dates, so read the publish date from each page. */
async function readAnthropic(): Promise<Story[]> {
  const xml = parser.parse(await (await get("https://www.anthropic.com/sitemap.xml")).text());
  const recent = list<any>(xml.urlset?.url)
    .filter((u) => /anthropic\.com\/(news|research|engineering)\/[^/]+$/.test(u.loc) && Date.now() - Date.parse(u.lastmod) < 7 * 86400_000)
    .sort((a, b) => Date.parse(b.lastmod) - Date.parse(a.lastmod)).slice(0, 8);
  const pages = await Promise.all(recent.map(async (u): Promise<Story | undefined> => {
    const html = await (await get(u.loc)).text().catch(() => "");
    const title = clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s*[|\\]\s*Anthropic$|\s+-\s+Anthropic$/, "");
    const date = html.match(/published_time" content="([^"]+)"/)?.[1];
    return title && date ? { title, url: u.loc, source: "Anthropic", date, topic: "Anthropic", text: "" } : undefined;
  }));
  return pages.filter((p) => p !== undefined);
}

const key = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").slice(0, 8).join(" ");

/** News about your own topics. Bing's feed gives the address of the original article. */
async function collectTopics(desk: Desk): Promise<string> {
  const topics = desk.job.topics!.split(/[,\n]/).map((t) => t.trim()).filter(Boolean).slice(0, 5), days = desk.job.days ?? 2, found: Story[] = [], seen = new Set<string>();
  const sites = (desk.job.sites ?? "").split(/[,\s]+/).map((s) => s.replace(/^https?:\/\/|\/.*$/g, "")).filter((s) => /^[\w-]+(\.[\w-]+)+$/.test(s)).slice(0, 4);
  for (const [i, topic] of topics.entries()) {
    desk.progress(`Topic ${i + 1} of ${topics.length}`);
    const words = topic.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [topic.toLowerCase()];
    const searches = [topic, ...sites.map((s) => `${topic} site:${s}`)];
    const results = await Promise.allSettled(searches.map(async (q) => list<any>(parser.parse(await (await get(`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss`)).text()).rss?.channel?.item)));
    results.forEach((r, n) => { if (r.status === "rejected") desk.note(`Could not search "${searches[n]}": ${r.reason?.message ?? r.reason}`); });
    const items = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
    for (const it of items) {
      const link = decode(str(it.link)); let url = ""; try { url = new URL(link).searchParams.get("url") ?? link; } catch { continue; }
      const title = clean(str(it.title)), text = clean(str(it.description)), about = `${title} ${text}`.toLowerCase();
      if (!/^https?:\/\//.test(url) || seen.has(url) || seen.has(key(title)) || !(Date.now() - Date.parse(str(it.pubDate)) < days * 86400_000) || !words.some((w) => about.includes(w))) continue;
      seen.add(url).add(key(title)); found.push({ title, url, source: clean(str(it["News:Source"])) || new URL(url).hostname, date: str(it.pubDate), topic, text });
    }
  }
  if (!found.length) throw new Error(`I found no news about ${topics.join(", ")} in the last ${days} days.`);
  desk.write("stories.json", JSON.stringify(found));
  return `Found ${found.length} stories.\n\n${found.map((s, i) => `${i + 1}. [${s.title}](${s.url}) (${s.source}, ${s.topic}, ${new Date(s.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })})`).join("\n")}`;
}
/** The original page must be open to us and talk about the same thing, otherwise the story is marked. */
async function checkSource(s: Story): Promise<boolean> {
  const full = await articleText(s.url).catch(() => ""), words = s.title.toLowerCase().match(/[a-z0-9]{4,}/g) ?? [];
  if (full.length < 300) return false;
  if (full.length > s.text.length) s.text = full;
  return words.filter((w) => full.toLowerCase().includes(w)).length >= words.length * 0.4;
}

export async function collectNews(desk: Desk): Promise<string> {
  if (desk.job.topics) return collectTopics(desk);
  desk.progress("Checking news sites");
  const tasks = [
    ...feeds.map((f) => ({ name: f.source, max: f.max, load: () => readFeed(f) })),
    { name: "Anthropic", max: 4, load: readAnthropic },
    ...hackerNews.map((q) => ({ name: `Hacker News (${q})`, max: 4, load: () => readHackerNews(q) })),
  ];
  const results = await Promise.allSettled(tasks.map((t) => t.load()));
  const usedBefore = new Set(state.reported);
  const seen = new Set<string>();
  const gather = (days: number) => {
    const found: Story[] = [];
    results.forEach((r, i) => {
      if (r.status !== "fulfilled") return;
      let taken = 0;
      for (const s of r.value) {
        const age = Date.now() - Date.parse(s.date);
        if (taken >= tasks[i]!.max || !(age < days * 86400_000) || !/^https?:\/\//.test(s.url)) continue;
        if (usedBefore.has(s.url) || seen.has(s.url) || seen.has(key(s.title))) continue;
        seen.add(s.url).add(key(s.title));
        found.push(s); taken++;
      }
    });
    return found;
  };
  results.forEach((r, i) => { if (r.status === "rejected") desk.note(`Could not read ${tasks[i]!.name}: ${r.reason?.message ?? r.reason}`); });
  const stories = gather(2);
  const quiet = ["Anthropic", "OpenAI", "Research"].filter((t) => !stories.some((s) => s.topic === t));
  if (stories.length < maxStories * 2 || quiet.length) {
    const older = gather(8).filter((s) => stories.length < maxStories * 2 || quiet.includes(s.topic));
    if (older.length) desk.note("It was a quiet couple of days, so some stories are up to a week old.");
    stories.push(...older);
  }
  if (!stories.length) throw new Error("No news could be loaded. Check your internet connection.");
  desk.write("stories.json", JSON.stringify(stories));
  return `Found ${stories.length} new stories.\n\n${stories.map((s, i) => `${i + 1}. [${s.title}](${s.url}) (${s.source}, ${s.topic})`).join("\n")}`;
}

export async function pickNews(desk: Desk): Promise<string> {
  const stories: Story[] = JSON.parse(desk.read("stories.json"));
  const count = Math.min(desk.job.light ? 4 : maxStories, stories.length);
  const answer = await desk.ask(
    `Pick the ${count} most important stories for someone following ${desk.job.topics ?? "AI, deep learning, transformers, OpenAI and Anthropic"}. ${desk.job.topics ? "" : "Prefer new models, research results and big company news."} Cover different topics. Skip ads, opinion and duplicates of the same event. Return their numbers, most important first.\n\n${material(stories.map((s, i) => `${i + 1}. [${s.topic}] ${s.title} (${s.source})`).join("\n"))}`,
    { schema: { type: "object", properties: { picks: { type: "array", items: { type: "integer" } } }, required: ["picks"], additionalProperties: false } },
  );
  const wanted = [...new Set<number>(JSON.parse(answer).picks)].map((n) => stories[n - 1]).filter((s) => s !== undefined);
  // The AI's order comes first. Then code guarantees every main topic is covered and none takes over.
  const ranked = [...new Set([...wanted, ...stories])];
  const picks = (desk.job.topics ? [...new Set(stories.map((s) => s.topic))] : ["Anthropic", "OpenAI", "Research"]).map((t) => ranked.find((s) => s.topic === t)).filter((s) => s !== undefined);
  for (const s of ranked) {
    if (picks.length < count && !picks.includes(s) && picks.filter((p) => p.topic === s.topic).length < (topicMax[s.topic] ?? 3)) picks.push(s);
  }
  picks.sort((a, b) => ranked.indexOf(a) - ranked.indexOf(b));
  desk.progress("Checking the original sources");
  const ok = await Promise.all(picks.map((s) => (s.url.includes("news.google.com") ? false : checkSource(s)))), sure = ok.filter(Boolean).length;
  desk.note(`Compared ${sure} of ${picks.length} stories with their original page. The others could not be opened, so please check them yourself.`);
  desk.write("picks.json", JSON.stringify(picks));
  return `Picked ${picks.length} of ${stories.length} stories.\n\n${picks.map((s, i) => `${i + 1}. **${s.topic}:** [${s.title}](${s.url}) (${s.source})${ok[i] ? ", checked with the original" : ""}`).join("\n")}`;
}

const material = (text: string) => `<material>\n${text}\n</material>`;

const privateNet = new net.BlockList();
for (const [ip, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.168.0.0", 16]] as const) privateNet.addSubnet(ip, bits);

/** Fetch an article's text. Links come from the internet, so never let one reach this computer or home network. */
async function articleText(url: string): Promise<string> {
  for (let hop = 0; hop < 4; hop++) {
    const { hostname, protocol } = new URL(url);
    const addresses = await dns.lookup(hostname, { all: true, family: 4 });
    if (protocol !== "https:" || addresses.some((a) => privateNet.check(a.address))) return "";
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(15_000), headers: { "user-agent": "Mozilla/5.0 (compatible; feed-reader)" } });
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) { url = new URL(next, url).href; continue; }
    if (!res.ok || !res.headers.get("content-type")?.includes("html")) return "";
    const html = await res.text();
    const paragraphs = (html.match(/<p[\s>][\s\S]*?<\/p>/gi) ?? []).map(clean).filter((p) => p.length > 60);
    return paragraphs.join(" ").slice(0, 3500);
  }
  return "";
}

export async function writeNews(desk: Desk): Promise<string> {
  const stories: Story[] = JSON.parse(desk.read("picks.json"));
  for (const [i, s] of stories.entries()) {
    desk.progress(`Writing story ${i + 1} of ${stories.length}`);
    if (s.text.length < 400 && !s.url.includes("news.google.com")) {
      const full = await articleText(s.url).catch(() => "");
      if (full.length > s.text.length) s.text = full;
    }
    if (s.text.length < 80) continue; // Headline only: better to say nothing than to guess.
    const answer = await desk.ask(
      `Write about this one news story, using only the text below.\n"what": what happened, in 2 short sentences.\n"why": ${desk.job.topics ? `why it matters for ${s.topic}` : "why it matters to someone learning AI"}, in 1 short sentence.\nPlain text, no markdown.\n\n${material(`${s.title}\n\n${s.text}`)}`,
      { schema: { type: "object", properties: { what: { type: "string" }, why: { type: "string" } }, required: ["what", "why"], additionalProperties: false } },
    );
    ({ what: s.what, why: s.why } = JSON.parse(answer));
  }
  const headlineOnly = stories.filter((s) => !s.what).length;
  if (headlineOnly) desk.note(`${headlineOnly} ${headlineOnly === 1 ? "story shows" : "stories show"} only the headline, because the site did not share its text.`);

  // Built from the real headlines, because small models mix up separate stories in a summary.
  const intro = `Top stories today: ${[...stories].sort((a, b) => Number(!a.what) - Number(!b.what)).slice(0, 3).map((s) => s.title.replace(/[.\s]+$/, "")).join("; ")}.`;
  const order = desk.job.topics ? [...new Set(stories.map((s) => s.topic))] : ["Anthropic", "OpenAI", "Research", "AI industry"];
  stories.sort((a, b) => order.indexOf(a.topic) - order.indexOf(b.topic) || Number(!a.what) - Number(!b.what));
  const report: Report = {
    date: new Date(desk.job.createdAt).toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" }),
    intro, stories, title: desk.job.topics ? desk.job.title.replace(/, \d{4}-\d\d-\d\d$/, "") : undefined,
  };
  desk.progress("Making the PDF and QR codes");
  const { pdf, left } = await renderPdf(report);
  if (left) desk.note(`${left} stories did not fit on 2 pages and are only in the text version.`);
  desk.write("report.json", JSON.stringify(report));
  desk.write("report.pdf", pdf);
  state.reported = [...new Set([...state.reported, ...stories.map((s) => s.url)])].slice(-600);
  return `# ${report.title ?? "AI news"}, ${report.date}\n\n${report.intro}\n\n${stories.map((s) => `### ${s.title}\n\n**${s.topic}** · ${s.source}\n\n${s.what ?? "Headline only. Open the link for the full story."}${s.why ? `\n\n**Why it matters:** ${s.why}` : ""}\n\n[Read more](${s.url})`).join("\n\n")}`;
}
