import { didWork } from "./activity.ts";
import { nameFor, state, type Step, type Work } from "./store.ts";

const STUCK_AFTER = 180; // seconds without any sign of progress
const secondsSince = (time: number | undefined) => (time ? Math.round((Date.now() - time) / 1000) : 0);
const average = (list: number[]) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : undefined);
const minutes = (s: number) => (s < 90 ? `${s} seconds` : `${Math.round(s / 60)} minutes`);

export function logWork(entry: Omit<Work, "at">) {
  state.work.push({ at: new Date().toISOString(), ...entry }); didWork(entry);
  if (state.work.length > 2000) state.work.splice(0, state.work.length - 2000);
}

/** The usual time for one kind of task. Only trusted after three finished ones. */
function usualTime(task: string) {
  const times = state.work.filter((w) => w.task === task && w.result === "done" && w.seconds !== undefined).map((w) => w.seconds!);
  return times.length >= 3 ? average(times) : undefined;
}

export function now(agentId: string): { state: "working" | "waiting" | "slow" | "stuck" | "needs" | "free"; text: string } {
  const mine: { step: Step; title: string; task: string }[] = state.jobs.flatMap((j) => j.steps.filter((s) => s.agentId === agentId).map((step) => ({ step, title: j.title, task: `${j.kind}: ${step.title}` })));
  const live = mine.find((x) => x.step.status === "working");
  if (live) {
    const { step } = live, busy = secondsSince(step.startedAt) - Math.round((step.waited ?? 0) / 1000), usual = usualTime(live.task);
    const doing = `${step.progress || step.title}, ${live.title.replace(/[.?!\s]+$/, "")}`;
    if (step.queued) return { state: "waiting", text: `${doing}. Waiting for the AI model, which is busy with another task.` };
    if (secondsSince(step.activeAt) > STUCK_AFTER) return { state: "stuck", text: `${doing}. No progress for ${minutes(secondsSince(step.activeAt))}.` };
    if (usual && busy > usual * 1.5 && busy > 60) return { state: "slow", text: `${doing}. ${minutes(busy)} so far, usually ${minutes(usual)}.` };
    return { state: "working", text: `${doing}. ${minutes(busy)} so far.` };
  }
  const failed = mine.find((x) => x.step.status === "failed");
  if (failed) return { state: "needs", text: `${failed.title}: ${failed.step.error}` };
  return { state: "free", text: "Not working on anything." };
}

/** Everything here is counted from real work. Nothing is estimated by the AI. */
export function teamReport() {
  const agents = state.agents.map((a) => {
    const work = state.work.filter((w) => w.agentId === a.id);
    const count = (r: Work["result"]) => work.filter((w) => w.result === r).length;
    const done = work.filter((w) => w.result === "done");
    const slow = done.filter((w) => { const usual = usualTime(w.task); return usual !== undefined && (w.seconds ?? 0) > usual * 1.5; }).length;
    const failed = count("failed"), sentBack = count("sentBack"), ended = done.length + failed;
    const verdict = !ended ? "No record yet"
      : ended < 3 ? "Too early to judge"
      : failed / ended > 0.25 ? "Often fails"
      : sentBack / Math.max(1, done.length) > 0.34 ? "Often needs changes"
      : slow / Math.max(1, done.length) > 0.34 ? "Often slower than usual"
      : "Working well";
    return { id: a.id, room: a.room, now: now(a.id), verdict, finished: done.length, averageSeconds: average(done.map((w) => w.seconds ?? 0)), failed, tooMuch: count("tooMuch"), sentBack, approved: count("approved"), appreciated: count("appreciated"), last: work.at(-1)?.at };
  });
  const day = (d: Date) => d.toLocaleDateString("en-CA");
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return d; })
    .map((d) => ({ day: day(d), finished: state.work.filter((w) => w.result === "done" && day(new Date(w.at)) === day(d)).length }));
  return { agents, days, since: state.work[0]?.at, recent: state.work.slice(-6).reverse().map((w) => ({ ...w, name: nameFor(w.agentId) ?? "Former agent" })) };
}
