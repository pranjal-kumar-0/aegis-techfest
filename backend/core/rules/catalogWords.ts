/**
 * The customer's comparison words against the catalog. "cheapest", "less bright", "same colour as my
 * other one" and a colour the customer named first are checked against the variant that was chosen,
 * using the product's real variants, their prices and stock, and the customer's other orders.
 * Plain code, no model. Each check can be wrong when the customer picked an item by name after the
 * agent listed options, which is why they are measured per rule on the train split.
 */
import type { Ctx } from "../context";
import { CHEAPEST, PRICIEST, aliasInText } from "../frame/intent";
import { loose } from "../text";
import { mentions, optionEquals, resolveItem, type ResolvedItem } from "../options";
import { intentOf, selectorTargets } from "./intent";
import { args, money, orderOf } from "./util";
import { fail, ok, type Outcome, type Rule } from "./types";
import type { Message, WriteTool } from "../types";

const ITEM_TOOLS: WriteTool[] = ["exchange_delivered_order_items", "modify_pending_order_items"];

const make = (id: string, label: string, run: (ctx: Ctx) => Outcome): Rule => ({ id, tier: 2, tools: ITEM_TOOLS, label, severity: "ASK", run });

/** Customer messages in order, lowercased. */
const userMsgs = (ms: Message[]): string[] => ms.flatMap((m) => (m.role === "user" ? [m.content.toLowerCase()] : []));

const pairs = (ctx: Ctx): { oldId: string; now: ResolvedItem; was: ResolvedItem }[] => {
  const o = orderOf(ctx);
  const a = args(ctx);
  if (!o) return [];
  const out: { oldId: string; now: ResolvedItem; was: ResolvedItem }[] = [];
  ((a.item_ids ?? []) as string[]).forEach((id, i) => {
    const now = resolveItem(ctx.state, (a.new_item_ids ?? [])[i] ?? "");
    const was = resolveItem(ctx.state, id);
    if (now && was) out.push({ oldId: id, now, was });
  });
  return out;
};

/** Rank of an option value on a scale the customer can compare, or null when it has none. */
const LADDERS = [["low", "medium", "high"], ["xxs", "xs", "s", "m", "l", "xl", "xxl"], ["small", "medium", "large"]];
export function rank(v: string): number | null {
  const t = v.toLowerCase().trim();
  for (const l of LADDERS) if (l.includes(t)) return l.indexOf(t);
  const m = /(\d+(\.\d+)?)/.exec(t);
  return m ? Number(m[1]) : null;
}

type Cmp = { re: RegExp; keys: RegExp; dir: 1 | -1 };
const COMPARATIVES: Cmp[] = [
  { re: /\b(less bright|dimmer|not as bright|lower brightness|lower in brightness)\b/, keys: /brightness/, dir: -1 },
  { re: /\b(brighter|more bright|higher brightness)\b/, keys: /brightness/, dir: 1 },
  { re: /\b(bigger|larger|more capacity|more storage|more space)\b/, keys: /^(capacity|storage|screen size|size|height|weight range|piece count)$/, dir: 1 },
  { re: /\b(smaller|less capacity)\b/, keys: /^(capacity|screen size|size|height|weight range|piece count)$/, dir: -1 },
  { re: /\b(longer battery|more battery|better battery)\b/, keys: /battery life/, dir: 1 },
  { re: /\b(lower pressure|less pressure)\b/, keys: /pressure/, dir: -1 },
  { re: /\b(higher pressure|more pressure)\b/, keys: /pressure/, dir: 1 },
];

/** Clause split of the customer's words. */
const clauses = (t: string) => t.split(/[.!?\n;]+|,| but | and then | then /).map((c) => c.trim()).filter(Boolean);

export const catalogRules: Rule[] = [
  make("t2.words.cheapest", "Cheapest or most expensive holds for the options the customer named before it", (ctx) => {
    const it = intentOf(ctx);
    if (it.totalBudget) return null;
    const ms = userMsgs(ctx.messages);
    // options named after the first message with the selector word are the customer echoing the agent's pick
    const upto = ms.findIndex((m) => CHEAPEST.test(m) || PRICIEST.test(m));
    if (upto < 0) return null;
    const text = ms.slice(0, upto + 1).join("\n");
    const ps = pairs(ctx);
    const targets = selectorTargets(text, ps.map((p) => p.now.product.name));
    const bad: string[] = [];
    for (const { now } of ps) {
      const sel = targets.get(now.product.name);
      if (!sel) continue;
      const named = Object.entries(namedAt(now, text)).filter(([k]) => now.options[k] !== undefined);
      const pool = Object.values(now.product.variants).filter((v) => v.available && named.every(([k, vals]) => v.options[k] !== undefined && [...vals].some((x) => optionEquals(x, v.options[k]!))));
      if (!pool.length) continue;
      const prices = pool.map((v) => v.price);
      const target = sel === "cheapest" ? Math.min(...prices) : Math.max(...prices);
      if (now.price !== target) bad.push(`${now.itemId} costs ${money(now.price)}, an in-stock variant costs ${money(target)}`);
    }
    return bad.length ? fail(`the customer asked for the cheapest or most expensive option: ${bad.join("; ")}`, { bad }) : ok("the chosen items are the cheapest or most expensive in stock");
  }),
  make("t2.words.compare", "The new item moves the way the customer's comparison word says", (ctx) => {
    const ps = pairs(ctx);
    if (!ps.length) return null;
    const cs = clauses(userMsgs(ctx.messages).join("\n"));
    const bad: string[] = [];
    let recent: string[] = [];
    const named = new Set<string>();
    for (const c of cs) {
      const here = ps.filter((p) => aliasInText(c, p.was.product.name)).map((p) => p.oldId);
      const hit = COMPARATIVES.find((x) => x.re.test(c));
      if (hit) {
        const targets = here.length ? here : recent.length ? recent : ps.length === 1 ? [ps[0]!.oldId] : [];
        for (const id of targets) {
          const p = ps.find((x) => x.oldId === id)!;
          const keys = Object.keys(p.was.options).filter((k) => hit.keys.test(k.toLowerCase()));
          if (!keys.length || named.has(`${id}|${hit.re}`)) continue;
          named.add(`${id}|${hit.re}`);
          const moves = keys.map((k) => {
            const a = rank(p.was.options[k]!), b = rank(p.now.options[k] ?? "");
            return a === null || b === null ? null : Math.sign(b - a) * hit.dir;
          });
          if (moves.some((x) => x === null)) continue;
          if (!moves.some((x) => x! > 0)) bad.push(`${p.was.product.name}: "${c.slice(0, 60)}" but ${keys.map((k) => `${k} goes from ${p.was.options[k]} to ${p.now.options[k] ?? "none"}`).join(", ")}`);
        }
      }
      if (here.length) recent = here;
    }
    return bad.length ? fail(`the new item does not go the way the customer asked: ${bad.join("; ")}`, { bad }) : ok("the new items go the way the customer's comparison words say");
  }),
];

function namedAt(now: ResolvedItem, text: string): Record<string, Set<string>> {
  const out: Record<string, Set<string>> = {};
  for (const v of Object.values(now.product.variants)) {
    for (const [k, val] of Object.entries(v.options)) if (mentions(text, val)) (out[k] ??= new Set()).add(val);
  }
  return out;
}
