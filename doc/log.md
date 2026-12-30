# Log

Every change and new idea goes here, newest day first.

## 2026-12-30, fourth part

### Ideas

- A short cinema tour of the office, with a personal text for every leader.
- Every department has its own colour and a clear order of people, with a leader.
- Click a person to see who they are and what they work on.
- A group chat for each room instead of the bar at the top, and a common group where everyone talks freely.
- Accept a talk in the chat, and we both walk to the meeting room.
- Say "stop" and "continue", and nothing is lost.
- Say "send that to me", and the team sends a PDF.
- A key for every movement.
- Call a meeting with everyone, a department, or only some people, in a room that is big enough.
- An activity page: what I did, what each person did, and what each team did.
- In a meeting I explain my plan, and each person asks questions. Who is still not sure writes me a personal message.
- Two videos: a short one that shows the idea, and a full presentation with a voice.

### Built

- Name boxes in the colour of the department, with the level. Leaders have a gold border.
- Info window: name, level, the team in order, work now and latest work.
- Leaders greet me when I enter and tell me how the work is going. Their monitor has the work of the whole room.
- Six chats on the left side. New work, finished work, problems and my decisions appear there.
- The common group: people share real concerns, and a colleague answers. "Any concerns?" asks everyone.
- One-to-one talks in the meeting room.
- "Stop" pauses the speaker at that word. "Continue" goes on from there. Also with key Z or the yellow button.
- "Send that to me": the team makes one PDF, puts it on my laptop under From my team, and emails a copy when email is set up.
- Keys for everything, and a help window with "?".
- A click on my own chair makes me stand up.
- Choose who comes to a meeting, or say "call a meeting with Research". A mix of teams and people works too.
- The meeting room has 6 chairs. For a bigger meeting the table grows, and more of the same chairs come: 10 or 14. Later it is small again.
- Question round: everyone thinks about my plan, asks one after another, and says what they will do. Small marks show who understands it.
- Personal chat: open questions arrive there after the meeting, with a button to talk about it.
- Activity page on the laptop, with a filter for each team and person. It is saved in `data/activity.jsonl`.
- A guide for the CEO, a study guide, all decisions, and all problems with their fixes.
- The videos are no longer between the project files on GitHub. They are on the branch `media`. The README shows only the short moving picture, without video links.
- A film: the CEO walks through the office and every team leader welcomes her. The [script](tour-script.md) is in this folder.
- "Where is everything saved?" in the start guide.
- Steps for getting reports by email, in the start guide.
- A start guide: how to start the office alone, and what to do when something does not work. Checked on six screen sizes, from 1024 x 600 to 2560 x 1440.
- Two videos, filmed in a copy of the office with sample data. The voices come from Kokoro, which runs on the computer. Every person has their own voice, and both videos have subtitles you can turn on.

### Fixed

- You never stand inside a chair or a person when you visit, pat or shake hands.
- One click on a chair is enough. Extra clicks no longer start the walk again or make me stand up. The round stools are seats too.
- The problem list shows an unfinished job once, not once for every step that was left.
- People overlapped with the chair they pulled out. Nobody held the chair while they walked around it, so it slid back into them. Now it stays, they stand in front of it, turn, and sit down with their feet in one place.
- Answers in a chat were sometimes written to the wrong person.
- A talk could follow me to another room.
- The picture was blurry. When the computer was busy, the office went down to 60 percent of the pixels and stayed there. Now it never goes below the real pixels of the screen, and it gets sharp again by itself.
- A new page on the laptop opened half scrolled down. Now every page starts at the top.
- Only three people could be chosen to present. Now everyone with finished work can.
- When I said well done to someone at a cafe table, I stood inside the table. Now I choose a free spot next to them.
- During a pat or a handshake, the camera could be right behind another person's head. Now it picks a side with a free view.
- The arrow on the floor moved away from the cursor. Now it lies exactly under it, and I walk around furniture to reach it.
- Looking through my own eyes while sitting showed the wall behind me.
- After leaving a talk with Esc, the keys did not work until I clicked the office.

## 2026-12-30, third part

### Ideas

- Click a room's sign to walk in, and its door to walk out.
- A private library with my own books and ideas. The agents can learn from it.
- People type on their keyboards while they work.
- I walk to someone's desk to see their screen, and the office stays visible around it.
- Nobody walks through things or people. I always go first.
- Only I decide when it is break time.

### Built

- Private library: a `library` folder with four sections. Every file is a book, with a summary, what we can learn, and more detail when I ask. The folder never goes to GitHub.
- Agents look in the library when a task or a question fits a book, and say which book they used.
- Typing at the desk, with moving fingers and text that appears on the monitor.
- Signs and glass doors that you can click.
- The laptop and monitors open in a window inside the office. The menu and side buttons stay.
- Walking manners: one person waits, the other passes. People step aside for me.
- Break time on the Schedule page: a daily time, or start and end it now. At other times everyone works at their desk.
- A new README, a video, a licence, and a guide to make this project yourself.

### Fixed

- Getting stuck in corners. My character could walk closer to a wall than the keys allowed, so every key was refused. Now you slide along walls and around corners.
- Clicking a sofa in my office opened someone's work. The sofa was mixed up with my assistant's screen, because both had "no desk number". Now you sit.
- "Walk out" appeared at the entrance of a room, and the floor arrow was hidden. The click area covered the whole opening. Now only the door, the sign and the space above count.
- People walked through a sofa and its table. The gap was seen as closed, so they went straight. All routes between seats are now checked.
- The office was slow. The whole building was drawn all the time. Now only the part you can see is drawn.
- Cards on the work board were cut off in the smaller laptop.

## 2026-12-30, second part

### Ideas

- A library, a cafe, and department rooms where each person has one job.
- A personal assistant who watches the project and tells me about problems.
- Work shown on a laptop and on monitors, like in a real office.
- The project starts with everyone introducing themselves, and I can skip it.

### Built

- Library, cafe, Research, Documents and Newsroom, with a longer hallway.
- Chairs that people pull back, sit on, and move closer to the table.
- Breaks: take a book and read it, make coffee, or look at a picture.
- Twelve new faces, so nobody looks the same.
- Documents team: turns a PDF into clean text, summarises every section, checks each point with the original, and makes a PDF.
- Research team: finds papers, notes the abstracts, and writes a literature review with real references. Tables open in Google Sheets.
- Newsroom team: news on my own topics, checked with the original page. Also a weekly newsletter.
- Library: every finished document in one place, with search, topics, sources and copies marked.
- Grace, my personal assistant: finds problems in the code, the AI model, the work and the page, and says which file and line. She also tells me what everyone did today.
- My laptop with a new work board: drawings for every type of work, faces, progress lines and four lanes.
- Monitors that show each person's work, a checklist for today, and a calendar.
- Introductions at the start. Skip them, or say "get started to work" and everyone walks to their desks.

### Fixed

- Mouths floated in front of the face. The mouth was a flat piece on a round face. It now follows the curve.
- Hands were in strange places. The arms used fixed angles, so the hands ended in the air. Now each hand goes to a real place: the table, the lap, a cup or a book.
- Arms disappeared while reading. One number was missing in the first moment, so the arm position could not be calculated.
- Grace found her first real mistake in our own code: people on their way to a desk had no seat yet. Fixed.

## 2026-12-30

### Ideas

- A multi-agent office where agents sit at desks, do real work, take feedback and join meetings.
- First jobs: papers, resume review, daily AI news. Later: GitHub review and a weekly planner.
- A walkable 3D office instead of a 2D one, based on photos of a real office style.
- Voice both ways, and email when I am away.

- Agents need my permission to speak in meetings.
- A double-click on someone's head means I appreciate their work.
- A dashboard that shows who works well, who is slow, and who is not working.
- Pictures before text.

### Decisions

- Start with three agents: Violet, Robert and Dalia. The most is five.
- Run a local AI model first, because it is free and private. Keep Claude as an option.
- Work from a conversation starts only after I say yes.
- The office is called agents.workspace, and all signs use our own words.

### Built

- Server, work board, and the paper, resume, news and free-form jobs.
- 3D entrance, office, meeting room and break room.
- Employees redesigned from my character sheets: white shirt, navy trousers, white shoes, badge, glasses, and expressions.
- Sitting poses for desks and the lounge, a neck tie, and beanbags in the break room.
- One speaker at a time, and only I can interrupt.
- Subtitles for everyone, and a saved conversation history.
- A see-through arrow on the floor that turns to any angle. Double-click to walk that way.
- Notification bar for finished work and questions, with buttons to review or talk.
- Full-screen computers with live progress and all past work.
- Dashboard with faces, progress rings and charts.
- Raised hands and permission to speak.
- Appreciation, with a big smile, a heart and a thank you.
- My own character, who can sit, stand, talk and present slides.
- Name signs at the doors. "Rest room" is now "Break room", because the old name can mean a toilet.

### Fixed

- Agents promised to open GitHub, which they cannot do. They now say so.
- Agents said they had started work before I agreed. They now ask first.
- Paper notes had wrong page numbers. Code now adds them.
- The resume review could suggest skills I do not have. It now shows a warning.
- The news report picked a joke page. Links without a real article are now left out.
- The page froze while loading the trees outside the windows.
