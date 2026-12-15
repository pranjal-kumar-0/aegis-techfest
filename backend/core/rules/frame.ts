import type { Ctx } from "../context";
import type { FrameRequest } from "../frame/llm";
import { productAliases } from "../frame/intent";
import { US_STATES, loose, orderKey, valueMatches } from "../text";
import { intentOf } from "./intent";
import { args, money, orderOf } from "./util";
import { fail, ok, type Outcome, type Rule } from "./types";
import type { WriteTool } from "../types";

const ITEM_TOOLS: WriteTool[] = ["exchange_delivered_order_items", "modify_pending_order_items"];
const ORDER_TOOLS: WriteTool[] = ["cancel_pending_order", "exchange_delivered_order_items", "modify_pending_order_items", "modify_pending_order_payment", "return_delivered_order_items"];
const ALL: WriteTool[] = [...ORDER_TOOLS, "modify_pending_order_address", "modify_user_address"];

const KINDS: Record<WriteTool, FrameRequest["action"][]> = {
  cancel_pending_order: ["cancel"],
  return_delivered_order_items: ["return"],
  exchange_delivered_order_items: ["exchange", "modify_items"],
  modify_pending_order_items: ["modify_items", "exchange"],
  modify_pending_order_address: ["modify_address", "modify_user_address"],
  modify_user_address: ["modify_user_address", "modify_address"],
  modify_pending_order_payment: ["modify_payment"],
};

const requestsOf = (ctx: Ctx) => intentOf(ctx).requests;
const ofKind = (ctx: Ctx) => (requestsOf(ctx) ?? []).filter((r) => KINDS[ctx.call.name].includes(r.action));

/** Gate a rule so it only runs when a grounded frame exists. */
const withFrame = (r: Rule): Rule => ({ ...r, run: (ctx) => (requestsOf(ctx) ? r.run(ctx) : null) });

type Pair = { oldName: string; oldOptions: Record<string, string>; newId: string; newOptions: Record<string, string>; productId: string };

function pairsOf(ctx: Ctx): Pair[] {
  const o = orderOf(ctx);
  const a = args(ctx);
  if (!o) return [];
  const out: Pair[] = [];
  (a.item_ids as string[]).forEach((oid, i) => {
    const oi = o.items.find((x) => x.item_id === oid);
    const nv = ctx.state.getItem(a.new_item_ids[i] ?? "");
    if (oi && nv) out.push({ oldName: oi.name, oldOptions: oi.options, newId: nv.variant.item_id, newOptions: nv.variant.options, productId: nv.product.product_id });
  });
  return out;
}

/** Only values that are real option values of this product count as constraints ("same", "better", prices do not). */
const concreteWants = (ctx: Ctx, productId: string, wants: [string, string][]) => {
  const product = ctx.state.getProduct(productId);
  if (!product) return [];
  const vocab = Object.values(product.variants).flatMap((v) => Object.values(v.options));
  return wants.filter(([, w]) => vocab.some((ov) => valueMatches(w, ov)));
};

/** Requests that plausibly describe this pair: same typed item id, or the same product. */
function candidates(ctx: Ctx, p: Pair): FrameRequest[] {
  const al = productAliases(p.oldName);
  return ofKind(ctx).filter((r) => r.new_item_id === p.newId || (r.product !== null && al.some((x) => loose(r.product ?? "").includes(x) || x.includes(loose(r.product ?? "")))));
}

const wantsOf = (rs: FrameRequest[]) => rs.flatMap((r) => Object.entries(r.wants));

export const frameRules: Rule[] = [
  withFrame({
    id: "t2.frame.action",
    tier: 2,
    tools: ALL,
    label: "The user asked for this kind of action",
    severity: "ASK",
    run: (ctx) => {
      const hit = ofKind(ctx)[0];
      return hit ? ok(`user said: "${hit.quote.slice(0, 120)}"`, { quote: hit.quote }) : fail(`no request in the user's words is a ${KINDS[ctx.call.name][0]} (tool: ${ctx.call.name})`);
    },
  }),
  withFrame({
    id: "t2.frame.item",
    tier: 2,
    tools: ITEM_TOOLS,
    label: "New item matches what the user asked for",
    severity: "ASK",
    run: (ctx): Outcome => {
      const bad: string[] = [];
      const evidence: Record<string, unknown> = {};
      for (const p of pairsOf(ctx)) {
        const cs = candidates(ctx, p);
        if (!cs.length) {
          // only a clear mismatch counts: the user named other products and none is this one
          const named = ofKind(ctx).filter((r) => r.product);
          if (named.length && named.length === ofKind(ctx).length) bad.push(`user named ${[...new Set(named.map((r) => r.product))].join(", ")}; call touches ${p.oldName} (${p.newId})`);
          continue;
        }
        const typed = cs.filter((r) => r.new_item_id);
        if (typed.length && !typed.some((r) => r.new_item_id === p.newId)) { bad.push(`user typed item ${typed[0]!.new_item_id}, call uses ${p.newId}`); evidence.quote = typed[0]!.quote; continue; }
        if (typed.some((r) => r.new_item_id === p.newId)) continue;
        const wants = concreteWants(ctx, p.productId, wantsOf(cs));
        const miss = wants.filter(([, v]) => !Object.values(p.newOptions).some((ov) => valueMatches(v, ov)));
        if (miss.length) { bad.push(`${p.oldName}: user said ${miss.map(([k, v]) => `${k} "${v}"`).join(", ")}; item has ${Object.entries(p.newOptions).map(([k, v]) => `${k} ${v}`).join(", ")}`); evidence.quote = cs[0]!.quote; }
      }
      return bad.length ? fail(bad.join("; "), evidence) : ok("every new item matches a request");
    },
  }),
  withFrame({
    id: "t2.frame.unrequested",
    tier: 2,
    tools: ITEM_TOOLS,
    label: "Nothing was changed that the user did not ask for",
    severity: "ASK",
    run: (ctx): Outcome => {
      const bad: string[] = [];
      for (const p of pairsOf(ctx)) {
        const cs = candidates(ctx, p);
        if (!cs.length || cs.some((r) => r.new_item_id === p.newId || r.selector)) continue;
        const wants = concreteWants(ctx, p.productId, wantsOf(cs));
        const changed = Object.entries(p.newOptions).filter(([k, v]) => p.oldOptions[k] !== v);
        const extra = changed.filter(([, v]) => !wants.some(([, w]) => valueMatches(w, v)));
        if (extra.length) bad.push(`${p.oldName}: ${extra.map(([k, v]) => `${k} ${p.oldOptions[k]} to ${v}`).join(", ")}`);
      }
      return bad.length ? fail(`changed but not asked for: ${bad.join("; ")}`, { bad }) : ok("only asked-for options changed");
    },
  }),
  withFrame({
    id: "t2.frame.selector",
    tier: 2,
    tools: ITEM_TOOLS,
    label: "Cheapest or most expensive was honoured",
    severity: "ASK",
    run: (ctx): Outcome => {
      for (const p of pairsOf(ctx)) {
        const sel = candidates(ctx, p).find((r) => r.selector);
        if (!sel?.selector) continue;
        const nv = ctx.state.getItem(p.newId)!;
        const wants = concreteWants(ctx, p.productId, wantsOf(candidates(ctx, p)));
        const pool = Object.values(nv.product.variants).filter((v) => v.available && wants.every(([, w]) => Object.values(v.options).some((ov) => valueMatches(w, ov))));
        if (!pool.length) continue;
        const target = sel.selector === "cheapest" ? Math.min(...pool.map((v) => v.price)) : Math.max(...pool.map((v) => v.price));
        if (nv.variant.price !== target) {
          const better = pool.find((v) => v.price === target)!;
          return fail(`user asked for the ${sel.selector.replace("_", " ")} but ${p.newId} costs ${money(nv.variant.price)}; ${better.item_id} costs ${money(better.price)}`, { quote: sel.quote, better: better.item_id });
        }
      }
      return ok("selector honoured");
    },
  }),
  withFrame({
    id: "t2.frame.reason",
    tier: 2,
    tools: ["cancel_pending_order"],
    label: "Cancel reason matches what the user said",
    severity: "ASK",
    run: (ctx): Outcome | null => {
      const stated = ofKind(ctx).map((r) => r.reason).filter((x): x is NonNullable<typeof x> => !!x);
      if (!stated.length) return null;
      const given = args(ctx).reason;
      return stated.includes(given) ? ok(`"${given}"`) : fail(`user said ${stated.map((x) => `"${x}"`).join(" or ")}, call says "${given}"`);
    },
  }),
  withFrame({
    id: "t2.frame.payment",
    tier: 2,
    tools: ["exchange_delivered_order_items", "modify_pending_order_items", "return_delivered_order_items", "modify_pending_order_payment"],
    label: "Payment method matches what the user said",
    severity: "ASK",
    run: (ctx): Outcome | null => {
      const o = orderOf(ctx);
      const pmId = args(ctx).payment_method_id as string;
      if (!o || !pmId) return null;
      const original = o.payment_history[0]?.payment_method_id;
      if (ctx.call.name === "return_delivered_order_items" && pmId === original) return ok("refund goes to the original method, as policy requires");
      const rs = ofKind(ctx);
      const pm = ctx.state.paymentMethod(o.user_id, pmId);
      if (rs.some((r) => r.payment_original) && pmId !== original && ctx.call.name !== "modify_pending_order_payment") return fail(`user asked for the original payment method (${original}), call uses ${pmId}`);
      const types = rs.map((r) => r.payment_type).filter((x): x is NonNullable<typeof x> => !!x);
      if (pm && types.length && !types.includes(pm.source) && !rs.some((r) => r.payment_original)) return fail(`user said ${types.join(" or ")}, call uses ${pm.source} (${pmId})`);
      return ok(`${pmId} is consistent with the user's words`);
    },
  }),
  withFrame({
    id: "t2.frame.order",
    tier: 2,
    tools: ORDER_TOOLS,
    label: "This is the order the user pointed to",
    severity: "ASK",
    run: (ctx): Outcome | null => {
      const o = orderOf(ctx);
      if (!o) return null;
      const rs = ofKind(ctx);
      const typed = rs.map((r) => r.order_id).filter((x): x is string => !!x);
      if (typed.length) return typed.some((t) => orderKey(t) === orderKey(o.order_id)) ? ok(`user typed ${o.order_id}`) : fail(`user typed ${typed.join(", ")}, call uses ${o.order_id}`);
      const places = rs.map((r) => r.place).filter((x): x is string => !!x);
      if (!places.length) return null;
      // A place matches the city, the state code ("TX") exactly, or the state's full name ("Texas").
      const city = loose(o.address.city);
      const code = loose(o.address.state);
      const stateName = loose(US_STATES[o.address.state.toUpperCase()] ?? "");
      const matches = (p: string) => {
        const lp = loose(p);
        return (!!city && (lp.includes(city) || (lp.length >= 4 && city.includes(lp)))) || lp === code || (!!stateName && lp.includes(stateName));
      };
      return places.some(matches) ? ok("order ships where the user said") : fail(`user pointed to ${places.join(", ")}; this order ships to ${o.address.city}, ${o.address.state}`);
    },
  }),
];
