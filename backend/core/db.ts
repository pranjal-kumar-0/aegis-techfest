import type { Db, Order, Product, User, Variant } from "./types";

export type DbIndex = {
  db: Db;
  /** item_id -> product + variant */
  items: Map<string, { product: Product; variant: Variant }>;
};

export function indexDb(db: Db): DbIndex {
  const items = new Map<string, { product: Product; variant: Variant }>();
  for (const product of Object.values(db.products)) {
    for (const variant of Object.values(product.variants)) {
      items.set(variant.item_id, { product, variant });
    }
  }
  return { db, items };
}

export const ORDER_ID = /^#W\d{7}$/;
export const ITEM_ID = /^\d{10}$/;
export const PAYMENT_ID = /^(credit_card|gift_card|paypal)_\d{7}$/;

export type { Order, User };
