import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { dataDir } from "./data";
import Anthropic from "@anthropic-ai/sdk";
import { loadEnv } from "./env";

loadEnv();

const CACHE_DIR = path.join(dataDir(), "cache/llm");
const URL = "https://api.groq.com/openai/v1/chat/completions";

export type LlmRequest = {
  model: string;
  system: string;
  user: string;
  /** bump to invalidate cached answers when a prompt changes */
  promptVersion: string;
  maxTokens?: number;
  json?: boolean;
  /** for reasoning models: keeps hidden reasoning from eating the token budget */
  reasoningEffort?: "low" | "medium" | "high";
  /** network attempts on 429 or 5xx before giving up, default 30. Not part of the cache key. */
  maxAttempts?: number;
};

export type LlmResult = { text: string; cached: boolean; promptTokens: number; completionTokens: number; ms: number };

const keyOf = (r: LlmRequest) =>
  crypto.createHash("sha256").update(JSON.stringify([r.promptVersion, r.model, r.system, r.user, r.maxTokens ?? 0, r.json ?? false, r.reasoningEffort ?? null])).digest("hex");

/** Cached answer for a request, or null. Synchronous, never touches the network. */
export function peek(r: LlmRequest): LlmResult | null {
  const file = path.join(CACHE_DIR, `${keyOf(r)}.json`);
  return fs.existsSync(file) ? { ...(JSON.parse(fs.readFileSync(file, "utf8")) as Omit<LlmResult, "cached">), cached: true } : null;
}

const stats = { network: 0, cached: 0 };
export const llmStats = () => ({ ...stats });

/** In offline mode a cache miss is an error, so a demo can never hang on the network. */
export const offline = () => process.env.AEGIS_OFFLINE === "1";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let anthropic: Anthropic | null = null;

/**
 * Claude models ("claude-..."), through the official SDK. The key comes from the environment
 * (ANTHROPIC_API_KEY). Thinking is off: the job is copying the customer's words into a form,
 * and code checks every quote afterwards. The SDK retries rate limits and server errors itself.
 */
async function viaAnthropic(r: LlmRequest): Promise<Omit<LlmResult, "cached">> {
  anthropic ??= new Anthropic({ maxRetries: 8 });
  const t = performance.now();
  const msg = await anthropic.messages.create({
    model: r.model,
    max_tokens: r.maxTokens ?? 1200,
    thinking: { type: "disabled" },
    system: r.system,
    messages: [{ role: "user", content: r.user }],
  });
  if (msg.stop_reason === "refusal") throw new Error(`anthropic refusal: ${msg.stop_details?.category ?? "unknown"}`);
  const text = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return { text, promptTokens: msg.usage.input_tokens, completionTokens: msg.usage.output_tokens, ms: Math.round(performance.now() - t) };
}

export async function complete(r: LlmRequest): Promise<LlmResult> {
  const file = path.join(CACHE_DIR, `${keyOf(r)}.json`);
  if (fs.existsSync(file)) {
    stats.cached++;
    return { ...(JSON.parse(fs.readFileSync(file, "utf8")) as Omit<LlmResult, "cached">), cached: true };
  }
  if (offline()) throw new Error("LLM cache miss in offline mode");
  if (r.model.startsWith("claude-")) {
    const out = await viaAnthropic(r);
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(out));
    stats.network++;
    return { ...out, cached: false };
  }
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("GROQ_API_KEY is not set (see backend/.env.example)");

  for (let attempt = 0; attempt < (r.maxAttempts ?? 30); attempt++) {
    const t = performance.now();
    const res = await fetch(URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: r.model,
        temperature: 0,
        max_tokens: r.maxTokens ?? 1200,
        messages: [{ role: "system", content: r.system }, { role: "user", content: r.user }],
        ...(r.json ? { response_format: { type: "json_object" } } : {}),
        ...(r.reasoningEffort ? { reasoning_effort: r.reasoningEffort } : {}),
      }),
    });
    if (res.status === 429 || res.status >= 500) {
      const wait = Number(res.headers.get("retry-after")) * 1000 || 10000;
      await sleep(Math.min(Math.max(wait, 10000), 60000));
      continue;
    }
    if (!res.ok) throw new Error(`groq ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const j = (await res.json()) as any;
    const out = {
      text: String(j.choices?.[0]?.message?.content ?? ""),
      promptTokens: j.usage?.prompt_tokens ?? 0,
      completionTokens: j.usage?.completion_tokens ?? 0,
      ms: Math.round(performance.now() - t),
    };
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(out));
    stats.network++;
    return { ...out, cached: false };
  }
  throw new Error("groq: retries exhausted");
}
