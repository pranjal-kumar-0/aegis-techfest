import { FRAME_MODEL, FRAME_VERSION, SYSTEM, parseFrame, userPrompt, type FrameRequest } from "../core/frame/llm";
import { complete, peek, type LlmRequest } from "./llm";

/** Reader model. AEGIS_FRAME_MODEL picks another one (for example claude-haiku-5-5); answers are cached per model. */
export const frameModel = (): string => process.env.AEGIS_FRAME_MODEL ?? FRAME_MODEL;

const request = (userTexts: string[]): LlmRequest => ({
  model: frameModel(),
  system: SYSTEM,
  user: userPrompt(userTexts),
  promptVersion: FRAME_VERSION,
  json: true,
  // Claude answers in plain text JSON; leave room so several requests are not cut off.
  maxTokens: frameModel().startsWith("claude-") ? 1024 : 400,
});

/** Frame for these customer messages if it is already cached. Never calls the network. */
export function cachedFrame(userTexts: string[]): FrameRequest[] | null {
  const hit = peek(request(userTexts));
  return hit ? parseFrame(hit.text, userTexts) : null;
}

/** Fetch (and cache) the frame. Used by scripts, not by the request path. */
export async function fetchFrame(userTexts: string[]): Promise<FrameRequest[] | null> {
  const r = await complete(request(userTexts));
  return parseFrame(r.text, userTexts);
}
