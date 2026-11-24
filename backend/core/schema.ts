import { z } from "zod";
import { ITEM_ID, ORDER_ID, PAYMENT_ID } from "./db";
import type { WriteTool } from "./types";

const orderId = z.string().regex(ORDER_ID, "order id must look like #W1234567");
const itemId = z.string().regex(ITEM_ID, "item id must be 10 digits");
const paymentId = z.string().regex(PAYMENT_ID, "payment method id must look like credit_card_1234567");

const address = {
  address1: z.string(),
  address2: z.string(),
  city: z.string(),
  state: z.string(),
  country: z.string(),
  zip: z.string(),
};

export const ARG_SCHEMAS = {
  cancel_pending_order: z.object({ order_id: orderId, reason: z.string() }).strict(),
  exchange_delivered_order_items: z
    .object({ order_id: orderId, item_ids: z.array(itemId), new_item_ids: z.array(itemId), payment_method_id: paymentId })
    .strict(),
  modify_pending_order_address: z.object({ order_id: orderId, ...address }).strict(),
  modify_pending_order_items: z
    .object({ order_id: orderId, item_ids: z.array(itemId), new_item_ids: z.array(itemId), payment_method_id: paymentId })
    .strict(),
  modify_pending_order_payment: z.object({ order_id: orderId, payment_method_id: paymentId }).strict(),
  modify_user_address: z.object({ user_id: z.string().min(1), ...address }).strict(),
  return_delivered_order_items: z
    .object({ order_id: orderId, item_ids: z.array(itemId), payment_method_id: paymentId })
    .strict(),
} satisfies Record<WriteTool, z.ZodType>;

export type Args<T extends WriteTool> = z.infer<(typeof ARG_SCHEMAS)[T]>;

export function parseArgs(tool: WriteTool, args: unknown) {
  return ARG_SCHEMAS[tool].safeParse(args);
}
