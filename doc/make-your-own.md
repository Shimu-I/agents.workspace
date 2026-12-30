# How you can also make this

I built this project by talking with an AI that writes code. You can do the same with any similar AI tool. This page shows the steps and the big idea, not every small detail.

## The big idea

Three simple parts work together:

- **A web page** that draws the 3D office.
- **A small program on your computer** that gives work to the agents and saves the results.
- **An AI model** that reads and writes.

An "agent" is not magic. It is the AI model with a name, a role, a list of rules and a small task.

## What you need

- An AI tool that can write code and run it on your computer.
- Node.js, which runs the small program.
- Ollama, which runs a free AI model on your computer.
- Pictures of offices and people you like, to show the style.

## The steps

### 1. Explain the idea and ask for a plan

Write what you want in your own words. Ask for suggestions, limits and steps before any code.

> I want an office where AI agents work at desks. I give them work, check it and give feedback. What do you suggest, and what are the limits?

### 2. Start with one useful job

Choose one job, such as "read this PDF and explain it". Make it work from start to end. A beautiful office with agents that do nothing is not useful.

### 3. Split the work into small steps

One agent reads, the next one summarises, and another one explains. Each agent uses the file from the one before. Small steps give better results than one big request.

### 4. Build the office

Share your pictures and describe the rooms. Ask the AI to copy the style, but use your own name and words on the walls. Start with one room, then add more.

### 5. Add the people

Describe their clothes, faces and movements. Look closely at hands, faces and sitting. These go wrong most often, so send a screenshot when something looks strange.

### 6. Make it feel alive

- Voice and subtitles, with one person speaking at a time.
- Typing at the desk, sitting down, and walking around furniture.
- A meeting where people raise a hand before they speak.

### 7. Give the agents honest rules

- Say it clearly when a task is too big.
- Never invent sources or numbers.
- Ask before starting work or sending anything.

Let normal code check the facts, such as links, page numbers and names. Do not trust only the AI.

### 8. Add memory

Make a folder for your own books and ideas. The program finds the parts that fit the task and gives them to the agent. This is how agents "learn" from your files.

### 9. Protect your data

Keep passwords, work and personal files out of GitHub. Ask the AI to check this before the first upload.

### 10. Use it, then improve it

I used the office every day and told the AI what felt wrong. Most of the good parts came from this step.

## Tips from my experience

- **Send a screenshot.** It explains a problem faster than words.
- **Say what you see and what you want.** "I click the sofa and someone's work opens. I want to sit."
- **Ask why it happened.** Then the same mistake is less likely to come back.
- **Ask for a real test.** The AI should open the page and try it, not only write the code.
- **Save often.** Many small uploads to GitHub make it easy to go back.
- **Keep a log.** Write down every idea and change. Mine is [here](log.md).

## Or start from this project

Copy it, change the names, rooms and jobs, and make it yours. The [licence](../LICENSE) allows this.

- [How it works](how-it-works.md)
- [The tools used](tech-stack.md)
