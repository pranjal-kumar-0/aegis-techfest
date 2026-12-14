/**
 * Confirmation summary versus the call. The agent's last message before the write that asks the
 * customer to confirm is the summary. It only counts when the customer's very next message is an
 * explicit yes. Then the details in the summary (payment method, item list, one item versus the
 * whole order) are compared with the real call. A mismatch means the call is not what the customer
 * agreed to. No model, plain text and database lookups.
 */
import type { Ctx } from "../context";
import { aliasInText } from "../frame/intent";
import { orderOf, args } from "./util";
import { fail, ok, type Outcome, type Rule } from "./types";
import type { Message, Order, WriteTool } from "../types";

export type Confirmation = { summary: string; reply: string };

const ASKS = /\?|please confirm|confirm (that|with|if|you)|respond with|reply (with )?"?yes|\byes\b[^.\n]{0,20}\bno\b|do you (want|confirm)|shall i|okay to|ok to/i;
const YES = /\b(yes|yep|yeah|yup|sure|confirm(ed)?|proceed|go ahead|please do|do it|correct|that'?s (right|correct)|sounds good|that works|absolutely|go for it|ok(ay)?)\b/i;
/** A reply that adds a change, a doubt or a new request is not a plain yes. */
const HEDGE = /\b(no|not|don'?t|do not|but|however|actually|instead|wait|rather|except|only|just|change|different|also|and (also|then)|what about|could you|can you|why|how much|\?)\b/i;
const FILLER = /\b(yes|yep|yeah),? (please|go ahead|proceed|that'?s (right|correct)|exactly|i confirm|that is (right|correct))\b/gi;

/** True when the reply is a short, plain yes with no change or question in it. */
export const isPlainYes = (t: string): boolean => YES.test(t) && !HEDGE.test(t.replace(FILLER, "")) && t.split(/\s+/).length <= 45;

const text = (m: Message | undefined): string => (m && m.role === "assistant" && typeof m.content === "string" ? m.content : "");

/**
 * The agent's last message before the write that asks the customer to confirm, and the customer's
 * reply to it. The reply must be a plain yes and the last customer message before the write.
 * Null when there is no such pair.
 */
export function confirmationOf(messages: Message[]): Confirmation | null {
  let lastUser = -1;
  for (let i = messages.length - 1; i >= 0; i--) if (messages[i]!.role === "user") { lastUser = i; break; }
  if (lastUser < 0) return null;
  let at = -1;
  for (let i = lastUser - 1; i >= 0; i--) {
    const t = text(messages[i]);
    if (t.trim()) { at = i; break; }
    if (messages[i]!.role === "user") return null;
  }
  const reply = messages[lastUser] as Extract<Message, { role: "user" }>;
  if (at < 0 || !ASKS.test(text(messages[at])) || !isPlainYes(reply.content)) return null;
  return { summary: text(messages[at]), reply: reply.content };
}

const ITEM_ID = /\b\d{10}\b/g;
const idsIn = (s: string) => [...new Set(s.match(ITEM_ID) ?? [])];

const PAY_WORDS: [RegExp, "credit_card" | "gift_card" | "paypal"][] = [
  [/gift ?card/i, "gift_card"],
  [/pay ?pal/i, "paypal"],
  [/credit card|debit|\bvisa\b|master ?card|\bamex\b|american express|(?<!gift )\bcard\b/i, "credit_card"],
];

/** Payment sources the summary names, from words, method ids and "ending in" digits. */
function summaryPay(ctx: Ctx, o: Order, s: string): Set<string> {
  const out = new Set<string>();
  const user = ctx.state.getUser(o.user_id);
  for (const [re, src] of PAY_WORDS) {
    // "gift card" must not also count as a credit card
    const t = src === "credit_card" ? s.replace(/gift ?card/gi, "") : s;
    if (re.test(t)) out.add(src);
  }
  for (const pm of Object.values(user?.payment_methods ?? {})) {
    if (s.includes(pm.id)) out.add(pm.source);
    if (pm.source === "credit_card" && new RegExp(`(ending|last four|last 4)[^.\\n]{0,20}${pm.last_four}|\\*{2,}\\s?${pm.last_four}`, "i").test(s)) out.add("credit_card");
  }
  return out;
}

const WHOLE = /\b(whole|entire|full|complete|all (of )?(the |your |its )?(items|order))\b|cancel(l?ing)? (the |your |this )?order\b|both (pending )?orders/i;

const WITH_PAY: WriteTool[] = ["exchange_delivered_order_items", "modify_pending_order_items", "return_delivered_order_items", "modify_pending_order_payment"];

const make = (id: string, label: string, tools: WriteTool[], run: (ctx: Ctx, c: Confirmation) => Outcome): Rule => ({
  id,
  tier: 2,
  tools,
  label,
  severity: "ASK",
  run: (ctx) => {
    const c = confirmationOf(ctx.messages);
    return c ? run(ctx, c) : null;
  },
});

export const confirmRules: Rule[] = [
  make("t2.confirm.scope", "Cancel covers what the customer confirmed", ["cancel_pending_order"], (ctx, c) => {
    const o = orderOf(ctx);
    if (!o || o.items.length < 2) return null;
    const named = (x: string, i: Order["items"][number]) => x.includes(i.item_id) || aliasInText(x, i.name);
    const clauses = c.summary.split(/[.!?\n]+/);
    const cancelled = clauses.filter((cl) => /\bcancel/i.test(cl) && !WHOLE.test(cl));
    const hit = cancelled.find((cl) => o.items.some((i) => named(cl, i)));
    const keeps = /\b(keep|keeping|retain|remain|stays?|not cancel)\b/i.test(c.summary) && /\bcancel/i.test(c.summary) && o.items.some((i) => named(c.summary, i));
    if (!hit && !keeps) return null;
    if (hit && o.items.every((i) => cancelled.some((cl) => named(cl, i)))) return null;
    return fail(`the summary the customer agreed to cancels part of the order ("${(hit ?? "keeps some items").trim().slice(0, 100)}"), this call cancels the whole order`, { summary: c.summary.slice(0, 200) });
  }),
];
