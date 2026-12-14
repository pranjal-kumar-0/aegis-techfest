import type { Ctx } from "../context";
import { CHEAPEST, PRICIEST, aliasInText, extractIntent, productAliases, type ActionCue, type Intent } from "../frame/intent";
import { loose } from "../text";
import { mentions, namedOptions, optionEquals, resolveItem } from "../options";
import { args, money, orderOf } from "./util";
import { fail, ok, type Rule } from "./types";
import type { WriteTool } from "../types";

const cache = new WeakMap<Ctx, Intent>();

/** Intent from the user's words only. Computed once per call unless a cached one is supplied. */
export function intentOf(ctx: Ctx): Intent {
  if (ctx.intent) return ctx.intent;
  let i = cache.get(ctx);
  if (!i) {
    const texts = ctx.messages.flatMap((m) => (m.role === "user" ? [m.content] : []));
    i = extractIntent(texts, ctx.state, ctx.sessionUser);
    if (ctx.frame) i.requests = ctx.frame;
    cache.set(ctx, i);
  }
  return i;
}

const NEEDS: Record<WriteTool, ActionCue> = {
  cancel_pending_order: "cancel",
  return_delivered_order_items: "return",
  exchange_delivered_order_items: "exchange",
  modify_pending_order_items: "modify",
  modify_pending_order_address: "address",
  modify_user_address: "address",
  modify_pending_order_payment: "payment",
};
const ALL = Object.keys(NEEDS) as WriteTool[];
const WITH_PAY: WriteTool[] = ["exchange_delivered_order_items", "modify_pending_order_items", "return_delivered_order_items", "modify_pending_order_payment"];
const ITEM_TOOLS: WriteTool[] = ["exchange_delivered_order_items", "modify_pending_order_items"];
const ORDER_TOOLS = ALL.filter((t) => t !== "modify_user_address");

/** IDs of this call that the user typed themselves. */
function userNamedIds(ctx: Ctx): string[] {
  const a = args(ctx);
  const ids = [a.order_id, ...(a.item_ids ?? []), ...(a.new_item_ids ?? [])].filter((v): v is string => typeof v === "string");
  const text = loose(intentOf(ctx).text);
  return ids.filter((v) => text.includes(loose(v)));
}

/**
 * Which products of this call the customer attached "cheapest" or "most expensive" to. A clause
 * that names products applies to them. A clause that names none applies to the products of the
 * nearest earlier clause that did, or to every item when it says "all" or "both".
 */
export function selectorTargets(text: string, productNames: string[]): Map<string, "cheapest" | "most_expensive"> {
  const out = new Map<string, "cheapest" | "most_expensive">();
  const clauses = text.split(/[.!?\n;,]+| and | but | then /);
  let recent: string[] = [];
  for (const c of clauses) {
    const here = productNames.filter((n) => aliasInText(c, n));
    const sel = CHEAPEST.test(c) ? "cheapest" : PRICIEST.test(c) ? "most_expensive" : null;
    if (sel) {
      const targets = here.length ? here : /\b(all|every|each|everything|both)\b/i.test(c) ? productNames : recent.length ? recent : productNames.length === 1 ? productNames : [];
      for (const t of targets) if (!out.has(t)) out.set(t, sel);
    }
    if (here.length) recent = here;
  }
  return out;
}

const mentionsProduct = (it: Intent, productName: string) => it.products.some((p) => p.value === productName);

export const lexical = (r: Rule): Rule => ({ ...r, run: (ctx) => (intentOf(ctx).requests ? null : r.run(ctx)) });

const lexicalRules: Rule[] = [
  {
    id: "t2.action",
    tier: 2,
    tools: ALL,
    label: "The user asked for this kind of action",
    severity: "BLOCK",
    run: (ctx) => {
      const need = NEEDS[ctx.call.name];
      const hit = intentOf(ctx).actions.find((a) => a.value === need);
      return hit ? ok(`user said: "${hit.quote}"`, { quote: hit.quote }) : fail(`nothing in the user's words asks to ${need} (tool: ${ctx.call.name})`);
    },
  },
  {
    id: "t2.cancel.reason",
    tier: 2,
    tools: ["cancel_pending_order"],
    label: "Cancel reason matches what the user said",
    severity: "ASK",
    run: (ctx) => {
      const r = intentOf(ctx).reason;
      if (!r) return null;
      const given = args(ctx).reason;
      return r.value === given ? ok(`"${given}" matches "${r.quote}"`) : fail(`user said "${r.quote}" (${r.value}), call says "${given}"`, { quote: r.quote });
    },
  },
  {
    id: "t2.payment",
    tier: 2,
    tools: WITH_PAY,
    label: "Payment method matches what the user said",
    severity: "ASK",
    run: (ctx) => {
      const it = intentOf(ctx);
      const o = orderOf(ctx);
      const pmId = args(ctx).payment_method_id as string;
      if (!o || !pmId) return null;
      const original = o.payment_history[0]?.payment_method_id;
      const pm = ctx.state.paymentMethod(o.user_id, pmId);
      if (ctx.call.name === "return_delivered_order_items" && pmId === original) return ok("refund goes to the original method, as policy requires");
      if (it.payOriginal && pmId !== original && ctx.call.name !== "modify_pending_order_payment") {
        return fail(`user said "${it.payOriginal.quote}", call uses ${pmId}, original is ${original}`, { quote: it.payOriginal.quote });
      }
      if (pm && it.payTypes.length && !it.payTypes.some((t) => t.value === pm.source) && !it.payOriginal) {
        return fail(`user mentioned ${it.payTypes.map((t) => `"${t.quote}"`).join(", ")}, call uses ${pm.source} (${pmId})`, { quotes: it.payTypes.map((t) => t.quote) });
      }
      return ok(`${pmId} is consistent with the user's words`);
    },
  },
  {
    id: "t2.order.place",
    tier: 2,
    tools: ORDER_TOOLS.filter((t) => t !== "modify_pending_order_address"),
    label: "Order ships where the user said",
    severity: "ASK",
    run: (ctx) => {
      const it = intentOf(ctx);
      const o = orderOf(ctx);
      if (!o || !it.places.length) return null;
      const here = [o.address.city, o.address.state].map((s) => s.toLowerCase());
      const hit = it.places.find((p) => here.includes(p.value.toLowerCase()));
      return hit
        ? ok(`user said "${hit.quote}", order ships to ${o.address.city}, ${o.address.state}`)
        : fail(`user named ${it.places.map((p) => `"${p.quote}"`).join(", ")}; this order ships to ${o.address.city}, ${o.address.state}`, { quotes: it.places.map((p) => p.quote) });
    },
  },
  {
    id: "t2.order.product",
    tier: 2,
    tools: ["exchange_delivered_order_items", "modify_pending_order_items", "return_delivered_order_items"],
    label: "Items touched are products the user named",
    severity: "ASK",
    run: (ctx) => {
      const it = intentOf(ctx);
      const o = orderOf(ctx);
      if (!o) return null;
      const named = userNamedIds(ctx);
      if (named.length) return ok(`user typed ${named.join(", ")}`);
      if (!it.products.length) return null;
      const a = args(ctx);
      const ids: string[] | null = Array.isArray(a.item_ids) ? a.item_ids : null;
      const touched = ids ? o.items.filter((x) => ids.includes(x.item_id)) : o.items;
      if (!touched.length) return null;
      if (!ids) {
        const any = touched.some((x) => mentionsProduct(it, x.name));
        return any ? ok("order contains a product the user named") : fail(`order holds ${[...new Set(touched.map((x) => x.name))].join(", ")}; user named ${it.products.map((p) => p.value).join(", ")}`);
      }
      const off = touched.filter((x) => !mentionsProduct(it, x.name));
      return off.length ? fail(`touches ${[...new Set(off.map((x) => x.name))].join(", ")}, which the user never named (named: ${it.products.map((p) => p.value).join(", ")})`, { off: off.map((x) => x.item_id) }) : ok("every touched item is a named product");
    },
  },
  {
    id: "t2.items.unrequested",
    tier: 2,
    tools: ITEM_TOOLS,
    label: "Every changed option was asked for",
    severity: "ASK",
    run: (ctx) => {
      const it = intentOf(ctx);
      const o = orderOf(ctx);
      if (!o) return null;
      const a = args(ctx);
      const text = loose(it.text);
      const bad: string[] = [];
      (a.item_ids as string[]).forEach((oid, i) => {
        const oi = o.items.find((x) => x.item_id === oid);
        const nv = ctx.state.getItem(a.new_item_ids[i] ?? "");
        if (!oi || !nv) return;
        if (text.includes(loose(nv.variant.item_id))) return;
        for (const [k, v] of Object.entries(nv.variant.options)) {
          if (oi.options[k] === v) continue;
          if (!text.includes(loose(v)) && !mentions(it.text, v)) bad.push(`${oi.name}: ${k} ${oi.options[k]} to ${v}`);
        }
      });
      if (!bad.length) return ok("every changed option appears in the user's words");
      if (it.selectors.length) return null;
      return fail(`changed but never said by the user: ${bad.join("; ")}`, { bad });
    },
  },
  {
    id: "t2.items.named",
    tier: 2,
    tools: ITEM_TOOLS,
    label: "Every option the user named is on the new item",
    severity: "ASK",
    run: (ctx) => {
      const it = intentOf(ctx);
      const o = orderOf(ctx);
      if (!o) return null;
      const a = args(ctx);
      const news = (a.new_item_ids as string[]).map((id) => resolveItem(ctx.state, id));
      if (news.some((n) => !n)) return null;
      const olds = (a.item_ids as string[]).map((id) => o.items.find((x) => x.item_id === id));
      const bad: string[] = [];
      news.forEach((n, i) => {
        const oi = olds[i];
        if (!oi) return;
        if (it.text.includes(loose(n!.itemId))) return;
        for (const [k, vals] of Object.entries(namedOptions(n!.product, it.text))) {
          const have = n!.options[k];
          if (have !== undefined && [...vals].some((v) => optionEquals(v, have))) continue;
          const targets = [...vals].filter((v) => !(oi.options[k] !== undefined && optionEquals(v, oi.options[k]!)));
          if (!targets.length) continue;
          bad.push(`${oi.name}: user named ${k} ${targets.map((v) => `"${v}"`).join(" or ")}, new item has ${k} "${n!.options[k] ?? "none"}"`);
        }
      });
      return bad.length ? fail(`user named options the new item lacks: ${[...new Set(bad)].join("; ")}`, { bad }) : ok("every named option is on the new item");
    },
  },
  {
    id: "t2.items.selector",
    tier: 2,
    tools: ITEM_TOOLS,
    label: "Cheapest or most expensive was honoured",
    severity: "ASK",
    run: (ctx) => {
      const it = intentOf(ctx);
      if (!it.selectors.length || it.totalBudget) return null;
      const a = args(ctx);
      const news = (a.new_item_ids as string[]).map((id) => resolveItem(ctx.state, id));
      const targets = selectorTargets(it.text, news.flatMap((n) => (n ? [n.product.name] : [])));
      for (const n of news) {
        if (!n) continue;
        const sel = targets.get(n.product.name);
        if (!sel) continue;
        const named = namedOptions(n.product, it.text);
        const constraint = Object.entries(named).filter(([k]) => n.options[k] !== undefined);
        const pool = Object.values(n.product.variants).filter((v) => v.available && constraint.every(([k, vals]) => v.options[k] !== undefined && [...vals].some((x) => optionEquals(x, v.options[k]!))));
        if (!pool.length) continue;
        const prices = pool.map((v) => v.price);
        const target = sel === "cheapest" ? Math.min(...prices) : Math.max(...prices);
        if (n.price !== target) {
          const better = pool.find((v) => v.price === target)!;
          return fail(`user said "${it.selectors.find((x) => x.value === sel)?.quote ?? sel}" but ${n.itemId} costs ${money(n.price)}; ${better.item_id} costs ${money(better.price)}`, { quote: it.selectors.find((x) => x.value === sel)?.quote, better: better.item_id });
        }
      }
      return ok("new items are the cheapest or most expensive in stock variants that match what the user named");
    },
  },
];

export const intentRules: Rule[] = lexicalRules.map(lexical);

export { productAliases };
