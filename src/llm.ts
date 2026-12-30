import Anthropic from "@anthropic-ai/sdk";

export const provider = process.env.AI_PROVIDER === "claude" ? "claude" : "ollama";
export const model = provider === "claude"
  ? process.env.CLAUDE_MODEL || "claude-opus-5-6"
  : process.env.OLLAMA_MODEL || "qwen2.5:3b";
const ollamaUrl = process.env.OLLAMA_URL || "http://127.0.0.1:11434";

/** How many characters of source text fit in one request. */
export const inputBudget = provider === "claude" ? 1_500_000 : 12_000;

export interface Ask {
  system: string;
  user: string;
  schema?: Record<string, unknown>;
  onText?: (textSoFar: string) => void;
  /** Called when this request gets its turn at the AI model. */
  onTurn?: () => void;
  /** Conversation goes ahead of queued work, so talking stays quick. */
  urgent?: boolean;
  /** Quiet work, such as reading new books. It steps aside as soon as you talk to someone, and tries again later. */
  background?: boolean;
  /** Stops the answer when you interrupt. */
  signal?: AbortSignal;
  /** Most words to write. Short limits keep conversation quick. */
  maxTokens?: number;
}

// A laptop can only run one local model request at a time; Claude can run several.
let free = provider === "claude" ? 5 : 1;
const waiting: (() => void)[] = [];
let quiet: AbortController | undefined;

export async function ask(req: Ask): Promise<string> {
  if (req.urgent && free === 0) quiet?.abort();
  if (free > 0) free--;
  else await new Promise<void>((resolve) => { if (req.urgent) waiting.unshift(resolve); else waiting.push(resolve); });
  try {
    req.signal?.throwIfAborted();
    const mine = req.background ? (quiet = new AbortController()) : undefined;
    if (mine) req = { ...req, signal: mine.signal };
    req.onTurn?.();
    const text = provider === "claude" ? await askClaude(req) : await askOllama(req);
    if (!text.trim()) throw new Error("The AI returned an empty answer. Try again.");
    return text.trim();
  } finally {
    if (req.background) quiet = undefined;
    const next = waiting.shift();
    if (next) next();
    else free++;
  }
}

async function askOllama({ system, user, schema, onText, signal, maxTokens = 2000 }: Ask): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${ollamaUrl}/api/chat`, {
      method: "POST",
      signal,
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
        format: schema,
        stream: true,
        keep_alive: "30m",
        options: { num_ctx: 8192, num_predict: maxTokens, temperature: 0.2 },
      }),
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new Error("Can't reach Ollama. Start it with: ollama serve");
  }
  if (!res.ok || !res.body) throw new Error(`Ollama error: ${(await res.text()).slice(0, 300)}`);
  let text = "", buffer = "";
  const decoder = new TextDecoder();
  for await (const chunk of res.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop()!;
    for (const line of lines.filter(Boolean)) {
      const data = JSON.parse(line);
      if (data.error) throw new Error(`Ollama error: ${data.error}`);
      text += data.message?.content ?? "";
      onText?.(text);
      if (data.done_reason === "length") throw new Error("The answer was too long and got cut off. Try a shorter input.");
    }
  }
  return text;
}

let client: Anthropic | undefined;
async function askClaude({ system, user, schema, onText, signal }: Ask): Promise<string> {
  client ??= new Anthropic();
  const stream = client.beta.messages.stream({
    model,
    max_tokens: 64000,
    system,
    messages: [{ role: "user", content: user }],
    output_config: { effort: "medium", ...(schema && { format: { type: "json_schema" as const, schema } }) },
    // If a safety check declines a request, let the API retry it on another Claude model.
    ...(!model.includes("haiku") && { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
  }, { signal });
  let text = "";
  stream.on("text", (delta) => { text += delta; onText?.(text); });
  const message = await stream.finalMessage();
  if (message.stop_reason !== "end_turn") throw new Error(`Claude stopped early (${message.stop_reason}). Try again.`);
  return message.content.map((b) => (b.type === "text" ? b.text : "")).join("");
}

/** Load the local model early, so the first conversation is not slow. */
export function warmUp() {
  if (provider === "ollama") fetch(`${ollamaUrl}/api/generate`, { method: "POST", body: JSON.stringify({ model, keep_alive: "30m", options: { num_ctx: 8192 } }) }).then((r) => r.arrayBuffer()).catch(() => {});
}
