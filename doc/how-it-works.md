# How it works

A simple overview, without the small details.

## The parts

```
Browser (3D office, voice, work board)
        |
Small server on this computer
        |
        +-- AI model (Ollama here, or Claude)
        +-- News websites (feeds)
        +-- Email (optional)
        +-- data/ folder (work, files, conversations)
```

## A job, step by step

1. You give work on the work board, or ask an agent and say yes when they offer to start.
2. The job is split into steps. For a paper: read, summarise, explain.
3. Each step goes to the agent with the right role. The next agent uses the file the last one made.
4. You read the result on their computer. Approve it, or write feedback. Feedback redoes that step and the ones after it.

## A conversation

1. You speak or type. The agents stay silent while you do.
2. Your words appear as subtitles.
3. The agent answers by voice with subtitles. In a meeting, they raise a hand, and speak when you allow it. Call someone by name, or say "everyone", and they may speak at once, one after another.
4. If you speak again, the current answer stops.
5. Every sentence is saved. **History** shows it, and agents remember the latest part.

Starting work from a conversation always needs your yes.

## A presentation

1. Press **Present**, then choose finished work or write your own slides. Each heading becomes a slide.
2. Your team walks to the meeting room, and your character stands next to the screen.
3. When you finish, the team raises hands with questions and comments. They have read your slides.

## The dashboard

Every finished, failed, approved or returned task is written down with the time it took. The dashboard only counts these records, and the AI does not estimate anything. Time spent waiting for the AI model is not counted against an agent.

- **Slow:** more than one and a half times the usual time for that task.
- **Stuck:** no progress for 3 minutes.

## The daily news

The server reads feeds from AI companies, news sites and research pages. It chooses a balanced set, an agent explains each story, and code builds the PDF and QR codes. The time can be changed on the work board. If the app was closed at that time, the report starts when you open it.

## Checks in the code

A small AI model can say wrong things, so some rules do not depend on it:

- Page numbers in paper notes are added by code.
- Skills and numbers that are not in your resume get a warning at the top of the review.
- Links and QR codes come from the news source, never from the AI.
- Requests agents cannot do, such as opening GitHub, get a fixed honest answer.

## Privacy

The server accepts connections only from this computer. Work and conversations stay in `data/`, and passwords stay in `.env`. Neither goes to GitHub.
