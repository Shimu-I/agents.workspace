# Tech stack

The [README](../README.md) has the short version. Here is every part, what it does, and why it was chosen.

## Front end

| Tool | What it does here | Why |
| --- | --- | --- |
| HTML and CSS | The laptop, monitors, chats and windows | Nothing to build |
| JavaScript modules | All logic in the page, in small files | The browser loads them directly |
| Three.js 0.188 | The 3D office, people, light and shadows | The most used 3D library for the web |
| Canvas 2D | Texts on signs, name boxes, monitors and boards | Sharp text on any surface |
| Web Speech API | Voices, and speech to text in Chrome | Part of the browser, free |

**No framework.** The page has few windows, and most of it is 3D. React would add a build step without solving a problem here.

## Back end

| Tool | What it does here | Why |
| --- | --- | --- |
| Node.js 22 | The server | One language for page and server |
| TypeScript 7 | All server code | Finds mistakes before you run it |
| `node:http` | Requests and files | Enough for about 30 actions, so no Express |

Node.js runs the TypeScript files directly. `npm run check` only looks for mistakes.

## Database

There is no database program. Everything is in normal files.

| Data | Format | Why |
| --- | --- | --- |
| People, tasks, chats, settings | One JSON file | Small, and easy to read |
| Conversations | One JSON line for each sentence | Adding a line is fast and safe |
| Work | Markdown, CSV and PDF files | You can open them without this app |
| Your library | Your own files | You stay the owner |

When would a database be better? With many users at the same time, or very many tasks. SQLite would be the next step.

## AI

| Tool | What it does here | Why |
| --- | --- | --- |
| Ollama | Runs the AI model on this computer | Free and private |
| `qwen2.5:3b` | Reads, summarises, writes and talks | Small enough for a laptop |
| Claude API, optional | The same work with higher quality | Change one line in `.env` |
| JSON schemas | Force the right shape of an answer | The code can trust the fields |

There is no agent framework. An agent is a role, a set of rules and a step in a workflow, written in about 160 lines in `engine.ts`.

## Libraries

| Library | What it does here |
| --- | --- |
| `three` | 3D |
| `@anthropic-ai/sdk` | Claude API |
| `unpdf` | Gets text out of PDF files |
| `pdfkit` | Makes PDF files |
| `qrcode` | QR codes in the news report |
| `fast-xml-parser` | Reads news feeds and paper databases |
| `nodemailer` | Sends email |

Only for development: `typescript` and the type files.

## Methods

| Method | Where |
| --- | --- |
| A* search on a map of squares | Walking around furniture |
| Inverse kinematics | Hands that reach a keyboard, cup or chair |
| Ray casting | What you click in 3D |
| Frustum culling and merged shapes | 60 frames per second |
| Word search with rare words counting more | Finding the right book |
| A waiting line with priority | One AI model for the whole team |

## Tools used to make it

- **Git and GitHub:** code, history, and an issue for each problem.
- **Claude Code:** wrote the code from conversations.
- **Chrome without a window:** tests the office by itself and records the videos.
- **FFmpeg:** cuts the videos.
- **Kokoro:** the voice in the presentation video. The app itself does not need it.
