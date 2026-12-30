import fs from "node:fs";
import path from "node:path";
import { state, type Work } from "./store.ts";

/** One thing that happened. "me" is you, "all" is the whole team. */
export interface Activity { at: string; who: string; kind: string; text: string; job?: string }
const file = path.resolve("data", "activity.jsonl"), KEEP = 5000;
const workText = (w: Omit<Work, "at">) => { const part = w.task.split(": ")[1] ?? w.task; return { done: `Finished "${part}" for ${w.title}`, failed: `Could not finish "${part}" for ${w.title}`, tooMuch: `Said that ${w.title} is too much work`, approved: `Got an approval for ${w.title}`, sentBack: `Got feedback on ${w.title}`, appreciated: "Got a well done from you" }[w.result]; };

const load = (): Activity[] => {
  try { return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).flatMap((l) => { try { return [JSON.parse(l) as Activity]; } catch { return []; } }).slice(-KEEP); }
  catch { // the first start: begin with the work that is already known
    const old = state.work.map((w) => ({ at: w.at, who: w.agentId, kind: w.result, text: workText(w) }));
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, old.map((a) => `${JSON.stringify(a)}\n`).join("")); return old;
  }
};
const list = load();
/** Write down what someone did. Every line is added to a file, so nothing is lost when the app closes. */
export function did(who: string, kind: string, text: string, job?: string) {
  const a: Activity = { at: new Date().toISOString(), who, kind, text, ...(job && { job }) };
  list.push(a); if (list.length > KEEP) list.shift();
  try { fs.appendFileSync(file, `${JSON.stringify(a)}\n`); } catch (e) { console.error("Activity:", e); }
}
export const didWork = (w: Omit<Work, "at">) => did(w.agentId, w.result, workText(w));
export const activity = (from = 0) => ({ total: list.length, list: list.slice(from ? -from : -1500) });
