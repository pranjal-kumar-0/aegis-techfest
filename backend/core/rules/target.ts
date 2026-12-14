/**
 * Does the write point at the right thing? Compares the call with the order and user record and with
 * the customer's own words: a write that changes nothing, a call on another item than the named
 * one, a product class that matches two items with no word to tell them apart, and "all of X" with a
 * write that covers fewer items. Plain code, no model.
 */
import type { Ctx } from "../context";
import { aliasInText } from "../frame/intent";
import { mentions } from "../options";
import { intentOf } from "./intent";
import { orderOf, args, ADDRESS_FIELDS } from "./util";
import { fail, ok, type Outcome, type Rule } from "./types";
import type { Address, Order, WriteTool } from "../types";

const norm = (v: unknown) => String(v ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const sameAddress = (a: Record<string, unknown>, b: Address) => ADDRESS_FIELDS.every((k) => norm(a[k]) === norm(b[k]));

const ITEM_TOOLS: WriteTool[] = ["exchange_delivered_order_items", "modify_pending_order_items", "return_delivered_order_items"];
const ordered = (t: WriteTool) => ITEM_TOOLS.includes(t);

/** Customer words only, from the messages before the call. */
const userText = (ctx: Ctx): string => intentOf(ctx).text;

const items = (o: Order, ids: unknown) => (Array.isArray(ids) ? o.items.filter((x) => (ids as string[]).includes(x.item_id)) : []);

/** Other items of the same product in this order, not touched by the call. */
const untouchedSiblings = (o: Order, touched: Order["items"]) => touched.flatMap((t) => o.items.filter((x) => x.product_id === t.product_id && !touched.some((y) => y.item_id === x.item_id)).map((x) => ({ of: t, sib: x })));

/** Words that settle which of two items of one product the customer means, beyond the product name. */
const ORDINAL = /\b(first|second|third|last|cheaper|cheapest|pricier|priciest|more expensive|less expensive|expensive one|bigger|larger|smaller|newer|older|other one|both|either|each|every|all)\b/i;

const make = (id: string, label: string, tools: WriteTool[], run: (ctx: Ctx) => Outcome): Rule => ({ id, tier: 2, tools, label, severity: "ASK", run });

export const targetRules: Rule[] = [
  make("t2.target.noop", "The write changes something", ["modify_pending_order_address", "modify_user_address", "modify_pending_order_items", "exchange_delivered_order_items", "modify_pending_order_payment"], (ctx) => {
    const a = args(ctx);
    const tool = ctx.call.name;
    if (tool === "modify_pending_order_address") {
      const o = orderOf(ctx);
      return o && sameAddress(a, o.address) ? fail(`the address in the call is already the address of order ${o.order_id}`) : o ? ok("the address differs from the order's address") : null;
    }
    if (tool === "modify_user_address") {
      const u = typeof a.user_id === "string" ? ctx.state.getUser(a.user_id) : undefined;
      return u && sameAddress(a, u.address) ? fail("the address in the call is already the user's default address") : u ? ok("the address differs from the user's address") : null;
    }
    if (tool === "modify_pending_order_payment") {
      const o = orderOf(ctx);
      const cur = o?.payment_history[0]?.payment_method_id;
      return o && cur === a.payment_method_id ? fail(`order ${o.order_id} is already paid with ${cur}`) : o ? ok("the payment method differs") : null;
    }
    const olds = (a.item_ids ?? []) as string[];
    const news = (a.new_item_ids ?? []) as string[];
    const same = olds.filter((x, i) => news[i] === x);
    return same.length ? fail(`item ${same.join(", ")} is exchanged for itself`) : ok("every item changes");
  }),
  make("t2.target.ambiguous", "The item is the only one the customer's words could mean", ITEM_TOOLS, (ctx) => {
    const o = orderOf(ctx);
    const a = args(ctx);
    if (!o || !Array.isArray(a.item_ids)) return null;
    const text = userText(ctx);
    const touched = items(o, a.item_ids);
    if (touched.some((t) => text.includes(t.item_id))) return null;
    const bad: string[] = [];
    for (const { of: t, sib } of untouchedSiblings(o, touched)) {
      if (!aliasInText(text, t.name)) continue;
      const diff = Object.keys({ ...t.options, ...sib.options }).filter((k) => t.options[k] !== sib.options[k]);
      const settled = diff.some((k) => [t.options[k], sib.options[k]].some((v) => v !== undefined && mentions(text, v))) || ORDINAL.test(text);
      if (!settled) bad.push(t.name);
    }
    return bad.length ? fail(`order ${o.order_id} holds more than one ${[...new Set(bad)].join(", ")} and nothing the customer said tells them apart`, { products: [...new Set(bad)] }) : ok("the customer's words point at one item");
  }),
  make("t2.target.all", "A request for all of a product is covered", ITEM_TOOLS, (ctx) => {
    const o = orderOf(ctx);
    const a = args(ctx);
    if (!o || !Array.isArray(a.item_ids)) return null;
    const touched = items(o, a.item_ids);
    const words = userText(ctx).split(/[^a-z0-9']+/).filter(Boolean);
    // "all my bookshelves": the product word follows within three words and is plural; "every" and "each" take the singular
    const plural = (w: string) => /(s|es)$/.test(w) || /ves$/.test(w);
    const asked = (name: string) => words.some((w, i) => {
      if (!/^(all|every|each|both)$/.test(w)) return false;
      const win = words.slice(i + 1, i + 6);
      const single = w === "every" || w === "each";
      return win.some((x, j) => (single || plural(x)) && (aliasInText(x, name) || aliasInText(`${win[j - 1] ?? ""} ${x}`, name)));
    });
    const bad = [...new Set(o.items.filter((x) => !touched.some((t) => t.item_id === x.item_id) && asked(x.name)).map((x) => x.name))];
    return bad.length ? fail(`the customer asked for all of ${bad.join(", ")}; order ${o.order_id} holds more of it than this call covers`, { products: bad }) : ok("the call covers every item the customer asked for in this order");
  }),
];
