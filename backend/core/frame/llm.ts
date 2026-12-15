/**
 * Structured intent from a language model, with one hard rule: the model may only
 * report what the customer literally said. Code drops any request or slot whose quote,
 * value or ID does not appear in the customer's messages.
 */
import { z } from "zod";
import { loose } from "../text";

export const FRAME_VERSION = "frame-v4";
export const FRAME_MODEL = "qwen/qwen3.8-27b";

export const ACTIONS = ["cancel", "modify_items", "exchange", "return", "modify_address", "modify_payment", "modify_user_address"] as const;

const nul = <T extends z.ZodTypeAny>(t: T) => t.nullish().transform((v) => v ?? null);

export const RequestSchema = z.object({
  action: z.enum(ACTIONS),
  product: nul(z.string()),
  order_id: nul(z.string()),
  place: nul(z.string()),
  wants: z.record(z.string(), z.string()).nullish().transform((v) => v ?? {}),
  new_item_id: nul(z.string()),
  selector: nul(z.enum(["cheapest", "most_expensive"])),
  payment_type: nul(z.enum(["credit_card", "gift_card", "paypal"])),
  payment_original: nul(z.boolean()),
  reason: nul(z.enum(["no longer needed", "ordered by mistake"])),
  quote: z.string().min(1),
});
export const FrameSchema = z.object({ requests: z.array(RequestSchema) });

export type FrameRequest = z.infer<typeof RequestSchema>;

export const SYSTEM = `From a retail customer's messages, list what they asked for, using only their words. Never guess.
Output compact JSON {"requests":[...]}, one per action, omitting any field that is null or empty:
action (cancel|modify_items|exchange|return|modify_address|modify_user_address|modify_payment; modify_items = unshipped order, exchange = delivered),
product, order_id (typed id), place (city/state naming an order),
wants ({option:value} the NEW item must have), new_item_id (typed), selector (cheapest|most_expensive),
payment_type (credit_card|gift_card|paypal), payment_original (true), reason (cancel: "no longer needed"|"ordered by mistake"),
quote (their exact words, under 120 chars).
Nothing actionable: {"requests":[]}.`;

export const userPrompt = (userTexts: string[]) =>
  userTexts.map((t, i) => `[customer message ${i + 1}]\n${t}`).join("\n\n");

const ENUMS: Record<string, readonly string[]> = {
  selector: ["cheapest", "most_expensive"],
  payment_type: ["credit_card", "gift_card", "paypal"],
  reason: ["no longer needed", "ordered by mistake"],
};
/** Order ids in this domain look like #W1234567. Anything else (a zip code, an item id) is not an order id. */
const ORDER_ID = /^#?W\d{7}$/i;

/**
 * Loosen one request before validation: an optional field with a value outside its allowed set
 * (a free-text cancel reason, a zip code given as an order id) is dropped, so the rest of the
 * request, such as the action and its quote, still counts.
 */
function cleanRequest(x: unknown): unknown {
  if (typeof x !== "object" || x === null) return x;
  const r: Record<string, unknown> = { ...(x as Record<string, unknown>) };
  for (const [k, allowed] of Object.entries(ENUMS)) if (r[k] != null && !allowed.includes(String(r[k]))) delete r[k];
  if (r.order_id != null && !ORDER_ID.test(String(r.order_id).trim())) delete r.order_id;
  return r;
}

/** Parse model output, keep only requests and slots grounded in the customer's words. */
export function parseFrame(text: string, userTexts: string[]): FrameRequest[] | null {
  const body = text.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return null;
  }
  // Check each request on its own: one malformed request (for example a missing quote) drops
  // only that request, not everything else the customer asked for.
  if (typeof raw !== "object" || raw === null || !Array.isArray((raw as { requests?: unknown }).requests)) return null;
  const valid = (raw as { requests: unknown[] }).requests.flatMap((x) => {
    const r = RequestSchema.safeParse(cleanRequest(x));
    return r.success ? [r.data] : [];
  });
  const parsed = { data: { requests: valid } };
  const all = loose(userTexts.join("\n"));
  const said = (s: string | null) => !!s && loose(s).length > 0 && all.includes(loose(s));

  const out: FrameRequest[] = [];
  for (const r of parsed.data.requests) {
    if (!said(r.quote)) continue;
    const wants: Record<string, string> = {};
    for (const [k, v] of Object.entries(r.wants)) if (said(v)) wants[k] = v;
    out.push({
      ...r,
      wants,
      order_id: said(r.order_id) ? r.order_id : null,
      place: said(r.place) ? r.place : null,
      new_item_id: said(r.new_item_id) ? r.new_item_id : null,
    });
  }
  return out;
}
