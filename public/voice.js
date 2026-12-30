// Speaking and listening, using the browser's own voices and speech recognition.
const synth = window.speechSynthesis;
const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
export const canListen = Boolean(Recognition);

const male = /\b(male|david|mark|james|daniel|george|guy|ryan|fred|alex|thomas|oliver|arthur|aaron|christopher|eric|brian|andrew)\b/i;
const female = /\b(female|zira|susan|hazel|samantha|karen|moira|tessa|jenny|aria|libby|sonia|emma|ava|michelle|fiona|victoria|google us english)\b/i;
let voices = [];
const load = () => { voices = (synth?.getVoices() ?? []).filter((v) => /^en/i.test(v.lang)); };
load(); synth?.addEventListener?.("voiceschanged", load);
export const hasVoices = () => voices.length > 0;

const queue = [];
let current = null, muted = false, held = false, stopCurrent = null;
export const speaking = () => Boolean(current);
export function setMuted(on) { muted = on; if (on) synth?.cancel(); }

/** Say something as one person. Lines wait their turn, so nobody talks over anyone. */
export function speak(line) { queue.push(line); if (!current) next(); }
/** While you are talking, everyone waits. */
export function hold(on) { held = on; if (!on && !current) next(); }
function next() {
  if (held || current) return;
  current = queue.shift() ?? null;
  if (!current) return;
  const { text, isFemale, look, onStart, onEnd } = current;
  onStart();
  let over = false;
  const done = (cut) => { if (over) return; over = true; clearTimeout(limit); onEnd(cut === true); current = null; stopCurrent = null; setTimeout(next, 350); };
  stopCurrent = done;
  // Reading time: used as subtitles when there is no voice, and as a safety limit when there is.
  const reading = 900 + text.length * 62;
  let limit = setTimeout(done, muted || !voices.length ? reading : reading * 2.5 + 4000);
  if (muted || !voices.length) return;
  const mine = voices.filter((v) => (isFemale ? female : male).test(v.name)), pool = mine.length ? mine : voices;
  // Chrome stops very long speech, so speak one sentence at a time.
  const parts = text.replace(/https?:\S+/g, "the link").match(/[^.!?]+[.!?]*\s*/g) ?? [text];
  parts.forEach((part, i) => {
    const u = new SpeechSynthesisUtterance(part);
    u.voice = pool[look % pool.length]; u.lang = u.voice.lang; u.rate = 1.02;
    u.pitch = mine.length ? 1 + (look % 3) * 0.05 : isFemale ? 1.25 : 0.75;
    if (i === parts.length - 1) u.onend = done;
    u.onerror = (e) => { if (e.error === "canceled" || e.error === "interrupted") done(); else { clearTimeout(limit); limit = setTimeout(done, reading); } };
    synth.speak(u);
  });
}
/** Stop everyone, so you can speak. */
export function hush() { queue.length = 0; const stop = stopCurrent; stop?.(true); synth?.cancel(); }

let recognizer = null;
export function listen({ onText, onFinal, onError, onStop }) {
  if (recognizer) { recognizer.stop(); return; }
  hold(true); hush();
  recognizer = new Recognition();
  recognizer.lang = "en-US"; recognizer.interimResults = true;
  let words = "";
  recognizer.onresult = (e) => { words = [...e.results].map((r) => r[0].transcript).join(" ").trim(); onText(words); };
  recognizer.onerror = (e) => onError({ "not-allowed": "Please allow the microphone in your browser, then try again.", "service-not-allowed": "This browser does not allow voice input. Open the office in Google Chrome.", network: "Voice input is not available here. Open the office in Google Chrome with internet, or type instead.", "no-speech": "I did not hear anything. Please try again.", "audio-capture": "No microphone was found." }[e.error] ?? "Voice input stopped. Please try again.");
  recognizer.onend = () => { recognizer = null; onStop(); if (words) onFinal(words); hold(false); };
  try { recognizer.start(); } catch (e) { recognizer = null; hold(false); onStop(); throw e; }
}
