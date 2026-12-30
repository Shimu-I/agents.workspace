![A short walk through the office](doc/media/tour.gif)

# agents.workspace

An office on your own computer where AI agents are your employees. You walk around in 3D, talk to them, give them work, and check it on their screens.

**[Take the office tour](https://github.com/Shimu-I/agents.workspace/blob/media/office-tour.mp4)** (a 1.5 minute film: walk in and meet every team leader)

More videos: **[quick look](https://github.com/Shimu-I/agents.workspace/blob/media/tour.mp4)** (1 minute) and **[full presentation](https://github.com/Shimu-I/agents.workspace/blob/media/presentation.mp4)** (7 minutes)

## What problem does it solve?

- **AI chats are hard to follow.** With many chats, you forget who is doing what. In an office, you just look around.
- **Small jobs take a lot of time.** Reading papers, checking documents and following the news happens again and again.
- **AI often hides its mistakes.** Here, agents say when they cannot do something, and important facts are checked with the original.
- **Private files should stay private.** Your books, notes and work stay on your computer.

## Why I made it

I wanted AI agents to feel like people in a team, not like a text box.

I wanted to walk into my own office, say hello, give someone a task, and see them typing at their desk. When the work is good, I say well done. When it is not, I explain what to change. When we need to talk together, I call a meeting.

I also find plain text boring. So this project shows things first, and explains them second.

[Read the full idea](doc/idea.md)

## Features

**The office**

- Walk through your own office, a team office, a meeting room, a cafe, a library and three department rooms.
- Click a room sign or a glass door to walk in. Click the door again to walk out.
- Sit on any chair or sofa, shake hands, and give presentations.
- People type at their desks, walk around furniture, and let you pass first.
- You decide the break time. Only then do people go to the cafe or the library.
- There is a key for every movement. Press `?` to see them.

**The team**

| Team | What they do |
| --- | --- |
| Team office (blue) | Read papers, compare a resume with a job, plan, and do free tasks |
| Documents (purple) | Turn a PDF into clean text, summarise each section, and check it with the original |
| Research (green) | Find papers and write a literature review with real references |
| Newsroom (orange) | Daily AI news, news on your own topics, and a weekly newsletter |
| Library (red) | Read your books and help the others use them |
| Grace, your assistant | Watches for problems and tells you what everyone did today |

- Each team has a leader with a gold border, and a clear order: Leader, Senior, Specialist, Junior.
- The leader greets you, tells you the news, and has the work of the whole room on one screen.
- Click a person to see who they are and what they work on.

**Your work**

- See all work on your laptop, on a board with pictures.
- Click someone's monitor. You walk to their desk and see what they are doing.
- Approve the work, or send it back with feedback.
- Say "send that to me". The team puts a PDF on your laptop and emails you a copy.

**Talking**

- Speak or type. One person speaks at a time, and only you can interrupt.
- Say "stop", and they stop at that word. Say "continue", and they go on.
- Call a meeting with everyone, one department, or only the people you choose. The table grows when more people come.
- Explain your plan, and each person asks questions about it. Who is still not sure sends you a personal message.
- Every room has a group chat. You see what is finished, what is new, and who needs you.
- In the common group, people share what worries them.
- When someone asks to talk, say yes. You both walk to the meeting room.

**Your library**

- Put your own PDFs, notes and ideas in the `library` folder.
- It has four sections: what I know, past work, future plans, and my ideas.
- Every file becomes a book on the shelf. Open it to see what is inside and what the team can learn from it.
- Click "Tell me more" to go deeper.

## Your data stays with you

- The app runs only on your computer. Other computers cannot open it.
- Your work, conversations and library are saved in normal folders on your computer.
- These folders and your passwords are never uploaded to GitHub.
- The AI model also runs on your computer, so it works without sending your text anywhere.

Some things do use the internet:

- News and paper searches send your search words to news and research websites.
- Speaking with a microphone in Chrome sends the sound to Google, which turns it into text. Typing does not.
- Email is off until you set it up. [Here is how](doc/start.md#get-your-reports-by-email).
- You can choose Claude as the AI model instead. Then the text it works on goes to Anthropic.

## Tech stack

| Part | What we use |
| --- | --- |
| Front end | HTML, CSS, JavaScript, Three.js for 3D, the browser's own voices |
| Back end | Node.js, TypeScript |
| Database | None. Everything is saved in normal files (JSON, Markdown, CSV, PDF) |
| AI | Ollama with `qwen2.5:3b` on your computer, or the Claude API |
| Libraries | unpdf, PDFKit, qrcode, fast-xml-parser, Nodemailer |

[See the full list, with reasons](doc/tech-stack.md)

## Limitations

- The agents work only while your computer and the app are on.
- The AI model on your computer is small. It can miss details or make mistakes, so please check important work.
- Long documents take time. Files with more than 30 pages may be refused, and a shorter version offered.
- Scanned PDFs without real text cannot be read.
- Tables are saved as CSV files. You can open them in Google Sheets, but they do not update by themselves.
- Many news websites block automatic reading. Then only the short text from their feed is used.
- Email, voice with a real microphone, and Claude as the model are built but not fully tested.

## Future work

- Review a GitHub profile or a project link.
- Plan my week and my routine.
- Give work by replying to an email.
- Keep the agents working when my computer is off.
- More detailed 3D characters.

[See the full plan](doc/plan.md)

## Start it

You need [Node.js](https://nodejs.org) 22.18 or newer, and [Ollama](https://ollama.com), which runs the AI model.

```bash
ollama pull qwen2.5:3b
npm install
cp .env.example .env
npm start
```

Then open <http://localhost:4310> in Chrome.

If `npm install` fails on a Windows disk under Linux, use `npm install --no-bin-links`.

| To do this | Do this |
| --- | --- |
| Walk | W A S D, or double-click the floor |
| Enter or leave a room | Click its sign or glass door |
| Look around | Drag with the mouse |
| Sit, stand up | Click a chair or sofa. Click it again to stand up |
| Talk to someone | Click their head |
| See who they are | Click their body |
| See their work | Click their monitor |
| Say well done | Double-click their head |
| Open the team chats | Press G |

[All keys and commands](doc/ceo-guide.md)

## Learn how it works

- [Start guide](doc/start.md): how to start it every day, and what to do when something does not work
- [CEO guide](doc/ceo-guide.md): how you work in the office
- [Study guide](doc/study-guide.md): the whole project, part by part
- [Decisions](doc/decisions.md): what we chose, and why
- [Problems](doc/problems.md): what went wrong, and how we solved it

## Contribution

- **[Shimu-I](https://github.com/Shimu-I)**: the idea, the design, the decisions and the testing.
- **Claude**, by Anthropic: wrote the code with me and helped my idea come to life.

Ideas and fixes are welcome. Please open an issue first, so we can talk about it.

## Licence

[MIT](LICENSE). You can use, change and share this project for free. Please keep the licence text with it.

## How you can also make this project

You do not need to be an expert. I explained my idea to an AI in normal words, looked at the result, and said what to change.

**[Read the step-by-step guide](doc/make-your-own.md)**. It works with any AI tool that can write code.
