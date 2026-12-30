# Start the office by yourself

## Every day

1. Open a terminal in the project folder. In your file manager, right-click the folder and choose **Open in Terminal**.
2. Type this and press Enter:

```bash
npm start
```

3. Wait for the line `Open office at http://localhost:4310`.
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
| No email arrives | Fill in the email settings in `.env`, and start again |
