/** Recognisers for the ID formats used by the retail tools. */

export type IdKind = "order" | "item" | "payment" | "user";

export const ORDER_RE = /#W\d{7}/g;
export const ITEM_RE = /\b\d{10}\b/g;
export const PAYMENT_RE = /\b(?:credit_card|gift_card|paypal)_\d{7}\b/g;

export function idKind(key: string, value: string): IdKind | null {
  if (/^#W\d{7}$/.test(value)) return "order";
  if (/^\d{10}$/.test(value)) return "item";
  if (/^(credit_card|gift_card|paypal)_\d{7}$/.test(value)) return "payment";
  if (key === "user_id") return "user";
  return null;
}

export type ArgId = {
  /** dotted path into args, e.g. item_ids.0 */
  path: string;
  key: string;
  value: string;
  kind: IdKind;
};

/** Every ID-shaped value in a call's arguments, in argument order. */
export function argIds(args: Record<string, unknown>): ArgId[] {
  const out: ArgId[] = [];
  for (const [key, v] of Object.entries(args)) {
    if (typeof v === "string") {
      const kind = idKind(key, v);
      if (kind) out.push({ path: key, key, value: v, kind });
    } else if (Array.isArray(v)) {
      v.forEach((x, i) => {
        if (typeof x !== "string") return;
        const kind = idKind(key, x);
        if (kind) out.push({ path: `${key}.${i}`, key, value: x, kind });
      });
    }
  }
  return out;
}

/** All IDs of any format inside a free string. */
export function idsInText(text: string): string[] {
  return [...(text.match(ORDER_RE) ?? []), ...(text.match(ITEM_RE) ?? []), ...(text.match(PAYMENT_RE) ?? [])];
}
