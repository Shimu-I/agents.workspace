import fs from "node:fs";
import path from "node:path";
import { assistant, staff, type Room } from "./teams.ts";

export type Role = "researcher" | "reviewer" | "planner";
export const roles: Role[] = ["researcher", "reviewer", "planner"];
export const MAX_AGENTS = 4;

export interface Agent { id: string; name: string; role: Role; specialty: string; /** Which body, hair and voice. */ look: number;
  /** Department staff have a room and a job title. The team office has neither. */ room?: Room; title?: string }
export interface Step {
  title: string; role: Role; output: string;
  agentId?: string; agentName?: string;
  status: "waiting" | "working" | "done" | "approved" | "failed";
  /** Steps done by plain code (no AI) can't take feedback. */
  automatic?: boolean;
  tooMuch?: boolean; doneAt?: string;
  /** While working: when it began, the last sign of progress, and time spent waiting for the AI model (ms). */
  startedAt?: number; activeAt?: number; queued?: boolean; waited?: number;
  progress?: string; draft?: string; error?: string; notes: string[]; feedback: string[];
}
export interface Job {
  id: string; kind: "paper" | "resume" | "news" | "custom" | "document" | "research"; title: string; createdAt: string;
  instructions?: string; daily?: boolean; /** Lighter version: less material, faster. */ light?: boolean; email?: string; steps: Step[];
  /** News only: your own topics and sites, and how many days to look back. */ topics?: string; sites?: string; days?: number;
  /** What happened, one line at a time. */ log?: { at: string; text: string }[];
}
/** One line in the work record, used by the dashboard. Kept even when the job is deleted. */
export interface Work { at: string; agentId: string; title: string; task: string; result: "done" | "failed" | "tooMuch" | "approved" | "sentBack" | "appreciated"; seconds?: number }
/** One message in a group chat. "me" is you. A request stays open until you answer it or the work changes. */
export interface Post {
  id: number; at: string; room: string; from: string; text: string;
  kind: "text" | "assigned" | "done" | "help" | "talk" | "offer" | "concern";
  /** What a concern is about, so nobody says the same thing again and again. */
  about?: string;
  job?: string; step?: number; answered?: "yes" | "later"; offer?: { kind: "custom" | "news"; agentId?: string; instructions: string };
}
export interface State {
  chat: Post[];
  /** PDFs the teams sent to your laptop. */
  inbox: { id: string; at: string; job: string; name: string; title: string; team: string; from: string; emailed?: boolean; seen?: boolean }[];
  agents: Agent[]; jobs: Job[]; work: Work[];
  news: { enabled: boolean; time: string; lastRun: string; weekly?: { enabled: boolean; day: number; topics: string; sites: string; lastRun: string } };
  /** When your assistant tells you what everyone did today. */
  daily: { enabled: boolean; time: string; lastRun: string };
  /** The break, set only by you. "until" is a break you started by hand; "skip" is a day you ended it early. */
  rest: { enabled: boolean; time: string; minutes: number; until?: number; skip?: string };
  /** Links already used in a report, so tomorrow's report has new stories. */
  reported: string[];
}

const dataDir = path.resolve("data");
const stateFile = path.join(dataDir, "state.json");
fs.mkdirSync(dataDir, { recursive: true });

export const state: State = fs.existsSync(stateFile)
  ? JSON.parse(fs.readFileSync(stateFile, "utf8"))
  : {
      agents: [
        { id: "a1", name: "Violet", role: "researcher", specialty: "", look: 0 },
        { id: "a2", name: "Robert", role: "reviewer", specialty: "", look: 1 },
        { id: "a3", name: "Dalia", role: "planner", specialty: "", look: 2 },
      ],
      chat: [], inbox: [], jobs: [], work: [], news: { enabled: true, time: "08:00", lastRun: "" }, daily: { enabled: true, time: "18:00", lastRun: "" }, rest: { enabled: false, time: "13:00", minutes: 30 }, reported: [],
    };

state.chat ??= []; state.inbox ??= []; state.rest ??= { enabled: false, time: "13:00", minutes: 30 }; state.work ??= []; state.daily ??= { enabled: true, time: "18:00", lastRun: "" }; // files saved by an older version
state.agents = [...state.agents.filter((a) => !a.room), ...staff];
/** The team office: the people you hire, call to meetings and give free tasks. */
export const core = () => state.agents.filter((a) => !a.room);
export const nameFor = (id?: string) => (id === assistant.id ? assistant.name : state.agents.find((a) => a.id === id)?.name);
for (const step of state.jobs.flatMap((j) => j.steps)) {
  if (step.status === "working" || step.status === "waiting") {
    step.status = "failed";
    step.error = "The app was closed before this finished. Press Retry.";
    delete step.draft; delete step.progress; delete step.startedAt; delete step.activeAt; delete step.queued; delete step.waited;
  }
}

export function save() {
  fs.writeFileSync(stateFile + ".tmp", JSON.stringify(state, null, 2));
  fs.renameSync(stateFile + ".tmp", stateFile);
}

/** Everything said in the office, one line per sentence spoken. Kept forever. */
export interface Said { at: string; who: string; agentId?: string; room: "talk" | "meeting" | "notice"; text: string }
const historyFile = path.join(dataDir, "conversations.jsonl");
export const conversations: Said[] = fs.existsSync(historyFile)
  ? fs.readFileSync(historyFile, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
  : [];
export function record(line: Omit<Said, "at">) {
  const said = { at: new Date().toISOString(), ...line };
  conversations.push(said);
  fs.appendFileSync(historyFile, JSON.stringify(said) + "\n");
}

export function filePath(jobId: string, name: string) {
  if (!/^[\w-]+$/.test(jobId) || !/^[\w-]+(\.[\w-]+)+$/.test(name)) throw new Error("Bad file name");
  return path.join(dataDir, "jobs", jobId, name);
}
export function writeFile(jobId: string, name: string, content: string | Buffer) {
  const file = filePath(jobId, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}
export const readFile = (jobId: string, name: string) => fs.readFileSync(filePath(jobId, name), "utf8");
export const hasFile = (jobId: string, name: string) => fs.existsSync(filePath(jobId, name));
