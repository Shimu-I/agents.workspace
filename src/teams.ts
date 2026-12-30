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
