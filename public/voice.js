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
  if (held || paused || current) return;
  current = queue.shift() ?? null;
  if (!current) return;
  current.onStart(); play(0);
}
let paused = false, turn = 0, place = () => 0; // place: the letter they are at now
export const isPaused = () => paused;
/** Say the current line, from this letter on. */
function play(from) {
  const { text: whole, isFemale, look, onEnd } = current, text = whole.slice(from), mine = ++turn;
  const done = (cut) => { if (mine !== turn) return; turn++; clearTimeout(limit); paused = false; onEnd(cut === true); current = null; stopCurrent = null; setTimeout(next, 350); };
  stopCurrent = done;
  // Reading time: used as subtitles when there is no voice, and as a safety limit when there is.
  const reading = 900 + text.length * 62, silent = muted || !voices.length, begin = performance.now();
  let limit = setTimeout(done, silent ? reading : reading * 2.5 + 4000), at = from, heard = false, since = begin, end = whole.length;
  place = () => { clearTimeout(limit); return heard ? at : Math.min(end, at + Math.floor((performance.now() - since) / 62)); };
  if (silent) return;
  const fit = voices.filter((v) => (isFemale ? female : male).test(v.name)), pool = fit.length ? fit : voices;
  // Chrome stops very long speech, so speak one sentence at a time.
  let start = from; const parts = text.match(/[^.!?]+[.!?]*\s*|[.!?]+\s*/g) ?? [text];
  parts.forEach((part, i) => {
    const link = /https?:/.test(part), u = new SpeechSynthesisUtterance(link ? part.replace(/https?:\S+/g, "the link") : part), first = start; start += part.length;
    u.voice = pool[look % pool.length]; u.lang = u.voice.lang; u.rate = 1.02;
    u.pitch = fit.length ? 1 + (look % 3) * 0.05 : isFemale ? 1.25 : 0.75;
    u.onstart = () => { if (mine === turn) { at = first; since = performance.now(); heard = false; end = first + part.length; } };
    u.onboundary = (e) => { if (mine === turn && !link && (e.name ?? "word") === "word") { at = first + e.charIndex; heard = true; } };
    if (i === parts.length - 1) u.onend = () => done();
    u.onerror = (e) => { if (mine !== turn) return; if (e.error === "canceled" || e.error === "interrupted") done(); else { clearTimeout(limit); limit = setTimeout(done, reading); } };
    synth.speak(u);
  });
}
/** Stop the person who talks at this word. They remember the place. */
export function pause() {
  if (!current || paused) return paused;
  const { text } = current, now = place(), word = Math.max(0, text.lastIndexOf(" ", Math.max(0, now)) + 1); paused = word || true; turn++; synth?.cancel();
  current.onPause?.(text.slice(0, word), text.slice(word)); return true;
}
/** They go on from the word where you stopped them. */
export function resume() {
  if (!paused) return false;
  const from = paused === true ? 0 : paused; paused = false; if (!current) { next(); return false; }
  current.onResume?.(); play(from); return true;
}
/** Stop everyone, so you can speak. What they wanted to say is gone. */
export function hush() { queue.length = 0; if (paused && current) { const c = current; turn++; paused = false; current = null; stopCurrent = null; c.onEnd(true); setTimeout(next, 350); } else stopCurrent?.(true); paused = false; synth?.cancel(); }

let recognizer = null;
export function listen({ onText, onFinal, onError, onStop }) {
  if (recognizer) { recognizer.stop(); return; }
  hold(true); pause(); // they wait at this word. "Continue" lets them go on
  recognizer = new Recognition();
  recognizer.lang = "en-US"; recognizer.interimResults = true;
  let words = "";
  recognizer.onresult = (e) => { words = [...e.results].map((r) => r[0].transcript).join(" ").trim(); onText(words); };
  recognizer.onerror = (e) => onError({ "not-allowed": "Please allow the microphone in your browser, then try again.", "service-not-allowed": "This browser does not allow voice input. Open the office in Google Chrome.", network: "Voice input is not available here. Open the office in Google Chrome with internet, or type instead.", "no-speech": "I did not hear anything. Please try again.", "audio-capture": "No microphone was found." }[e.error] ?? "Voice input stopped. Please try again.");
  recognizer.onend = () => { recognizer = null; onStop(); hold(false); if (words) onFinal(words); else resume(); };
  try { recognizer.start(); } catch (e) { recognizer = null; hold(false); onStop(); throw e; }
}
