# Start the office by yourself

## Every day

1. Open a terminal in the project folder. In your file manager, right-click the folder and choose **Open in Terminal**.
2. Type this and press Enter:

```bash
npm start
```

3. Wait for the line `Office open at http://localhost:4310`.
4. Open **http://localhost:4310** in Chrome.
5. Press **Meet your team**, or skip the introductions.

**To stop:** go to the terminal and press `Ctrl` + `C`. Your work is saved.

Closing only the browser does not stop the office. The team keeps working until you stop it in the terminal.

## The first time on a new computer

1. Install [Node.js](https://nodejs.org) 22.18 or newer.
2. Install [Ollama](https://ollama.com), and get the AI model:

```bash
ollama pull qwen2.5:3b
```

3. In the project folder, install the parts it needs:

```bash
npm install
```

On a Windows disk under Linux, use `npm install --no-bin-links`.

## Get your reports by email

When this is set up, "send that to me" and the daily news also arrive in your inbox. These steps are for Gmail.

1. Open your Google account, go to **Security**, and turn on **2-Step Verification**. App passwords work only when it is on.
2. Open https://myaccount.google.com/apppasswords and create an app password. Google shows 16 letters. Copy them.
3. In the project folder, open the file `.env`. Its name starts with a dot, so your file manager may hide it. Press `Ctrl` + `H` to see it on Linux. If there is no `.env`, copy `.env.example` and name the copy `.env`.
4. Fill in these lines:

| Line | What to write |
| --- | --- |
| `SMTP_USER=` | Your Gmail address. The office sends from it |
| `SMTP_PASS=` | The 16 letters, without spaces. Never your normal password |
| `EMAIL_TO=` | The address that gets the PDFs. It can be the same one |

5. Save the file. Stop the office with `Ctrl` + `C`, and type `npm start` again.
6. Test it: go to someone with finished work and say "send that to me". Look in your spam folder too.

Good to know:

- Leave `SMTP_HOST` and `SMTP_PORT` as they are for Gmail. For another email provider, write the names from their help page.
- On your laptop in the office, the page **Problems** shows "Email is not set up" until all lines are filled in.
- The password stays in `.env` on your computer. This file is never uploaded to GitHub. Do not show it to anyone, and do not write the password in a chat.
- To stop the emails, make `SMTP_PASS=` empty and start again. You can also delete the app password in your Google account.

## Where is everything saved?

In normal files on your own computer. There is no separate database program to install or start. Everything is still there after a restart.

| Folder or file | What is inside |
| --- | --- |
| `data/state.json` | Your team, all work and its steps, chats and settings |
| `data/conversations.jsonl` | Everything you and your team said |
| `data/activity.jsonl` | What everyone did, with the time |
| `data/jobs` | The files from each piece of work: PDFs, texts and tables |
| `library` | Your own books |

- Do not delete `data` or `library`. Copy them to a safe place now and then.
- They are never uploaded to GitHub.

## Does it fit my screen?

Yes. The office always fills the browser window, on a laptop and on a big monitor.

- Press `F11` for full screen. Press it again to go back.
- Everything too big or too small? Press `Ctrl` and `-`, or `Ctrl` and `+`. `Ctrl` and `0` is normal size.
- It works best when the window is at least 1000 pixels wide.

## The picture is not sharp

- The office uses at least the real pixels of your screen. When the computer is very busy, it becomes a little simpler, and then sharp again.
- Close other heavy programs, such as games or video editors.
- In Chrome, open `chrome://settings/system` and turn on **Use graphics acceleration when available**.

## When something does not work

| You see | What to do |
| --- | --- |
| `EADDRINUSE` in the terminal | The office is already running. Open http://localhost:4310 |
| The page does not open | Look at the terminal. Is `npm start` still running? |
| "My AI model is not responding" | Start Ollama. Type `ollama serve` in a second terminal |
| No voice | Press the sound button at the top. Some Linux computers need the program `speech-dispatcher` |
| The microphone button does nothing | Use Chrome, and allow the microphone. Typing always works |
| No email arrives | Follow [the email steps](#get-your-reports-by-email). "Email failed" next to the work usually means that the app password is wrong |
| I click a chair and do not sit | One click is enough. A blue ring shows the chair you are walking to. Wait two or three seconds. Chairs of your employees are not free |
