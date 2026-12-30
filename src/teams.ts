import type { Agent } from "./store.ts";

export type Room = "document" | "research" | "news" | "library";
/** The department rooms. Everyone has one clear job, and passes the result to the next person. */
export const rooms: Record<Room, string> = { document: "Documents", research: "Research", news: "Newsroom", library: "Library" };

const person = (id: string, room: Room, name: string, look: number, role: Agent["role"], title: string, specialty: string): Agent => ({ id, room, name, look, role, title, specialty });
export const staff: Agent[] = [
  person("d1", "document", "Oliver", 7, "researcher", "Converter", "I turn PDF files into clean text and check that nothing is missing."),
  person("d2", "document", "Hazel", 8, "planner", "Summariser", "I write a short summary of every section."),
  person("d3", "document", "Marcus", 9, "reviewer", "Checker", "I compare the summaries with the original and make the final report."),
  person("r1", "research", "Iris", 10, "researcher", "Paper finder", "I search the paper databases and remove duplicates."),
  person("r2", "research", "Felix", 11, "researcher", "Abstract analyst", "I collect the abstracts and note the goals, methods and findings."),
  person("r3", "research", "Naomi", 12, "planner", "Paper reader", "I read the papers, compare them and write the literature review."),
  person("n1", "news", "Leo", 13, "researcher", "News finder", "I look for the latest stories on your topics."),
  person("n2", "news", "Clara", 14, "reviewer", "Fact checker", "I pick what matters and check it with the original source."),
  person("n3", "news", "Ethan", 15, "planner", "Editor", "I write the newsletter and make the PDF."),
  person("l1", "library", "Rose", 16, "researcher", "Librarian", "I keep every document in order, so anyone can find it again."),
];
/** Your personal assistant. She is not part of a team: she looks after the project itself. */
export const assistant = { id: "pa", name: "Grace", look: 6 };

/** A department, or the team office. */
export type Team = Room | "office";
export const teamOf = (a: Agent): Team => a.room ?? "office";
/** The colour of each team, shown in the name box above every head. */
export const colors: Record<Team, string> = { office: "#2f6d9b", document: "#75519a", research: "#2a7a4d", news: "#ad5718", library: "#9a3b52" };
/** At most four people in a team, one below the other. */
export const levels = ["Leader", "Senior", "Specialist", "Junior"];
/** In a department, the person who makes the final result leads, and the work comes up from below. In the team office, the first one leads. */
export function ranked(agents: Agent[], team: Team) { const list = agents.filter((a) => teamOf(a) === team); return team === "office" ? list : list.reverse(); }
export const leaderOf = (agents: Agent[], team: Team): Agent | undefined => ranked(agents, team)[0];
export function placeOf(agents: Agent[], a: Agent) { const list = ranked(agents, teamOf(a)), i = list.findIndex((x) => x.id === a.id); return { team: teamOf(a), color: colors[teamOf(a)], level: levels[Math.min(i, levels.length - 1)]!, leader: i === 0, boss: list[i - 1]?.id }; }
