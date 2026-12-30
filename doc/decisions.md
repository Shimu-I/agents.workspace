# Engineering decisions

Each decision has what we chose, what else was possible, and why.

## The system

| Decision | Other options | Why |
| --- | --- | --- |
| A web page with a local server | Desktop app, game engine | Runs everywhere, and the server can read files |
| Node.js runs TypeScript directly | A build tool | One command to start, fewer things that can break |
| No page framework | React, Vue | Few windows, and the 3D part does not need it |
| Plain files, no database | SQLite, PostgreSQL | One user, small data, easy to read and copy |
| The page asks for the state every 1.5 seconds | WebSockets | Simple, and it recovers by itself after a restart |
| One server process | A process for each agent | Agents share one AI model anyway |

## The AI

| Decision | Other options | Why |
| --- | --- | --- |
| Local model first, Claude as an option | Cloud only | Free and private. Quality can be raised later with one setting |
| A small model, `qwen2.5:3b` | Bigger models | It fits in a normal laptop and answers in seconds |
| Fixed steps for each kind of work | Let agents plan freely | A small model gets lost in open plans. Fixed steps are easy to check |
| Agents pass files | Agents chat with each other | Every step can be opened and repeated |
| Code does everything exact | Ask the AI for all | Page numbers, links, references, counts and times are never invented |
| A checker compares with the original | Trust the summary | Small models change numbers sometimes |
| Work starts only after your yes | Start at once | Words in a conversation are easy to misunderstand |
| Fixed answers for impossible requests | Let the AI answer | The AI promised things it cannot do |
| Conversation goes first in the line | First come, first served | Waiting for a reply feels bad. Waiting for a report is normal |
| Word search in the library | Search with a second AI model | Fast, no extra model, easy to explain |

## The team

| Decision | Other options | Why |
| --- | --- | --- |
| Departments where each person has one job | Everyone can do all | You always know whom to ask, and mistakes are easy to find |
| At most four people in a room | No limit | Easy to overview, and the local AI does one thing at a time |
| Rank comes from the work order | A separate list of ranks | The person who makes the final result leads. Nothing to keep in sync |
| Colour on the name box | Colour on the walls | You recognise people anywhere, also in the cafe |
| Gold border for leaders | A crown or another shirt | Clear from far away, and the clothes stay the same |
| Leaders speak when you enter, but not every time | Always, or never | Useful news, without repeating |
| Room work on the leader's monitor | A new page | You learn it by walking, like in a real office |

## Talking

| Decision | Other options | Why |
| --- | --- | --- |
| One voice at a time, only you interrupt | Several voices | You can follow it |
| Raised hands in meetings | Everyone answers | You decide who speaks |
| A chat for each room | One bar at the top | Messages stay in order, and the screen stays free |
| Chat messages about work come from code | The AI writes them | They are always true |
| Agents ask to talk only for a reason | Random small talk | Each request is worth your time |
| A private talk is in the meeting room | At the desk | It feels like a real meeting, and others can work |
| Stop keeps the word, a new topic clears it | Always start again | You lose nothing when you only need a moment |
| Concerns come from real data | Let the AI invent feelings | A concern should be something you can solve |
| Activity is a file where lines are only added | Put it in the main data file | Fast, and nothing is lost when the app closes |
| One question at a time in a meeting | A list with all questions | It feels like a real talk, and you can answer by voice |
| Open questions become personal messages | Keep asking until it is clear | A meeting must be able to end |
| The table grows with the meeting | Always a big table | The room looks right for 2 people and for 14 |
| You choose who comes to a meeting | Always the same three people | A small meeting is faster, because each person needs time to think |
| PDFs go only to your own email | Any address | No private file can leave by mistake |
| Voice from the browser | A paid voice service | Free, nothing to install |

## The office

| Decision | Other options | Why |
| --- | --- | --- |
| Shapes made in code | Downloaded 3D models | Small, fast, no licence questions |
| Hands go to a target | Fixed angles for each pose | A hand always lands on the table, cup or keyboard |
| A map of squares with costs | Closed or open only | People prefer wide ways but can still reach a sofa |
| Fixed order for who waits | Both decide freely | Two people can never wait for each other forever |
| You always go first | Equal rules | It is your office |
| People move only in the break | Free walking all day | Calm, and it is clear who works |
| Laptop and monitor in a window | Full screen | You never leave the office |
| Click a body for information, a head to talk | Always talk | You see who it is first |
| Draw only visible areas | Lower quality | Fast, and it still looks good |

## Privacy and sharing

| Decision | Other options | Why |
| --- | --- | --- |
| Only this computer can connect | Open in the home network | Your files are private |
| `data/`, `library/` and `.env` are not uploaded | Upload an example | No risk of sharing something private |
| The video uses a copy with sample data | Record the real office | Nothing private is visible |
| MIT licence | Stricter licences | Everyone can learn from it and use it |
