import { FRAME_MODEL, FRAME_VERSION, SYSTEM, parseFrame, userPrompt, type FrameRequest } from "../core/frame/llm";
import { complete, peek, type LlmRequest } from "./llm";

const request = (userTexts: string[]): LlmRequest => ({
  model: FRAME_MODEL,
  system: SYSTEM,
  user: userPrompt(userTexts),
  promptVersion: FRAME_VERSION,
  json: true,
  maxTokens: 400,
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
