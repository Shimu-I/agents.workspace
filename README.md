# agents.workspace

A small 3D office on your own computer, where AI agents work as your employees.
You walk around, talk to them by voice, give them work, check it on their computers, and call meetings.

Three agents work here now: **Violet** (researcher), **Robert** (reviewer) and **Dalia** (planner). You can add up to five.

## What they can do

- Read a research paper or PDF, summarise it, and explain it in simple words.
- Compare a resume with a job description, and say what is wrong and what to improve.
- Write a daily AI news report of up to 2 pages, with a QR code for every story, and email it to you.
- Do a free-form writing task, also using a file a teammate made.
- Say politely when a task is too much, and offer a lighter version.

## What you can do

- Walk around as your own character, sit down, and give presentations on the meeting room screen.
- Talk one to one, or call a meeting. Everyone waits for your permission to speak.
- Open an agent's computer in full screen to see their work and live progress.
- See finished work and questions in the notification bar.
- Check who is working, slow, stuck or free on the dashboard.
- Show appreciation with a double-click on someone's head.

## Start it

You need [Node.js](https://nodejs.org) 22.18 or newer and [Ollama](https://ollama.com).

```bash
ollama pull qwen2.5:3b
npm install
cp .env.example .env
npm start
```

Then open <http://localhost:4310> in Chrome.

If `npm install` fails on a Windows (NTFS) disk under Linux, use `npm install --no-bin-links`.

Email is optional. To turn it on, fill in the `SMTP_` lines and `EMAIL_TO` in `.env`. For Gmail, use an app password, not your normal password.

## Move around

| To do this | Do this |
| --- | --- |
| Walk | W A S D or arrow keys |
| Walk with the mouse | Point at the floor, then double-click where the arrow points |
| Turn the arrow | Mouse wheel, or Q and R |
| Sit or stand | C, near a free chair |
| Change between seeing yourself and your own eyes | V |
| Look around | Drag with the mouse |
| Talk to someone | Click them, or press E when you are near |
| See their work | Click their computer screen |
| Say well done | Double-click their head |

## Read more

- [Idea and motivation](doc/idea.md)
- [Plan and future](doc/plan.md)
- [How it works](doc/how-it-works.md)
- [Tech stack](doc/tech-stack.md)
- [Log of changes and ideas](doc/log.md)
