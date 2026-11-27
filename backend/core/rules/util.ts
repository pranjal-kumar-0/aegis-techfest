import type { Ctx } from "../context";
import type { Order } from "../types";

/** Arguments are zod-validated by tier 0 before any other rule runs. */
export const args = (ctx: Ctx) => ctx.call.args as Record<string, any>;

export const orderOf = (ctx: Ctx): Order | undefined => {
  const id = args(ctx).order_id;
  return typeof id === "string" ? ctx.state.getOrder(id) : undefined;
};

/** Items in `wanted` (with multiplicity) that `have` does not contain. */
export function missingFrom(wanted: string[], have: string[]): string[] {
  const left = [...have];
  const missing: string[] = [];
  for (const w of wanted) {
    const i = left.indexOf(w);
    if (i === -1) missing.push(w);
    else left.splice(i, 1);
  }
  return missing;
}

export const money = (n: number) => `$${n.toFixed(2)}`;

export const ADDRESS_FIELDS = ["address1", "address2", "city", "state", "country", "zip"] as const;

const AFFIRM = /\b(yes|yep|yeah|yup|sure|ok|okay|confirm|confirmed|proceed|go ahead|please do|do it|correct|right|sounds good|that works|absolutely|go for it)\b/i;
export const affirms = (text: string) => AFFIRM.test(text);
