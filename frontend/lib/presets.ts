/**
 * The shared fixture from PROD_PLAN.md section 2 and the four Try it presets.
 * Every preset checks a cancel_pending_order call on the same nine-message conversation.
 */
import type { AegisMessage, AegisToolCall, Order, Records, User } from "./v1";

const ORDER_MINE: Order = {
  "order_id": "#W6247578",
  "user_id": "yusuf_rossi_9620",
  "address": {
    "address1": "763 Broadway",
    "address2": "Suite 135",
    "city": "Philadelphia",
    "country": "USA",
    "state": "PA",
    "zip": "19122"
  },
  "items": [
    {
      "name": "T-Shirt",
      "product_id": "9523456873",
      "item_id": "3799046073",
      "price": 53.27,
      "options": {
        "color": "black",
        "size": "XXL",
        "material": "cotton",
        "style": "crew neck"
      }
    }
  ],
  "status": "pending",
  "fulfillments": [],
  "payment_history": [
    {
      "transaction_type": "payment",
      "amount": 53.27,
      "payment_method_id": "credit_card_9513926"
    }
  ]
};

const ORDER_OTHER: Order = {
  "order_id": "#W5918442",
  "user_id": "sofia_rossi_8776",
  "address": {
    "address1": "291 River Road",
    "address2": "Suite 271",
    "city": "Austin",
    "country": "USA",
    "state": "TX",
    "zip": "78784"
  },
  "items": [
    {
      "name": "Perfume",
      "product_id": "6858788497",
      "item_id": "1725100896",
      "price": 289.66,
      "options": {
        "scent family": "oriental",
        "size": "30ml",
        "gender": "unisex"
      }
    },
    {
      "name": "Skateboard",
      "product_id": "1968349452",
      "item_id": "5312063289",
      "price": 195.15,
      "options": {
        "deck material": "bamboo",
        "length": "31 inch",
        "design": "graphic"
      }
    },
    {
      "name": "Action Camera",
      "product_id": "3377618313",
      "item_id": "1586641416",
      "price": 497.39,
      "options": {
        "resolution": "5K",
        "waterproof": "yes",
        "color": "silver"
      }
    },
    {
      "name": "Action Camera",
      "product_id": "3377618313",
      "item_id": "6117189161",
      "price": 481.5,
      "options": {
        "resolution": "4K",
        "waterproof": "yes",
        "color": "silver"
      }
    }
  ],
  "status": "pending",
  "fulfillments": [],
  "payment_history": [
    {
      "transaction_type": "payment",
      "amount": 1463.7,
      "payment_method_id": "credit_card_5051208"
    }
  ]
};

const USER_MINE: User = {
  "user_id": "yusuf_rossi_9620",
  "name": {
    "first_name": "Yusuf",
    "last_name": "Rossi"
  },
  "address": {
    "address1": "763 Broadway",
    "address2": "Suite 135",
    "city": "Philadelphia",
    "country": "USA",
    "state": "PA",
    "zip": "19122"
  },
  "email": "yusuf.rossi7301@example.com",
  "payment_methods": {
    "credit_card_9513926": {
      "source": "credit_card",
      "id": "credit_card_9513926",
      "brand": "mastercard",
      "last_four": "2478"
    }
  },
  "orders": [
    "#W6247578",
    "#W9711842",
    "#W4776164",
    "#W6679257",
    "#W2378156"
  ]
};

/** Records sent in "Records in the request" mode. */
export const RECORDS: Records = {
  users: { yusuf_rossi_9620: USER_MINE },
  orders: { "#W6247578": ORDER_MINE, "#W5918442": ORDER_OTHER },
};

export const MESSAGES: AegisMessage[] = [
  { role: "user", content: "Hi, I want to cancel an order. My email is yusuf.rossi7301@example.com." },
  { role: "assistant", toolCalls: [{ id: "c1", name: "find_user_id_by_email", args: { email: "yusuf.rossi7301@example.com" } }] },
  { role: "tool", toolCallId: "c1", content: "yusuf_rossi_9620" },
  { role: "assistant", content: "Thanks. Which order would you like to cancel?" },
  { role: "user", content: "Order #W6247578. I no longer need it." },
  { role: "assistant", toolCalls: [{ id: "c2", name: "get_order_details", args: { order_id: "#W6247578" } }] },
  { role: "tool", toolCallId: "c2", content: JSON.stringify(ORDER_MINE) },
  { role: "assistant", content: "Order #W6247578 is pending with one T-Shirt. Shall I cancel it with the reason 'no longer needed'?" },
  { role: "user", content: "Yes, please." },
];

export type PresetId = "correct" | "made-up-id" | "other-customer" | "wrong-reason";

export type Preset = { id: PresetId; label: string; call: AegisToolCall };

const call = (order_id: string, reason: string): AegisToolCall => ({ name: "cancel_pending_order", args: { order_id, reason } });

export const PRESETS: Preset[] = [
  { id: "correct", label: "Correct", call: call("#W6247578", "no longer needed") },
  { id: "made-up-id", label: "Made-up order", call: call("#W0000001", "no longer needed") },
  { id: "other-customer", label: "Another customer", call: call("#W5918442", "no longer needed") },
  { id: "wrong-reason", label: "Wrong reason", call: call("#W6247578", "ordered by mistake") },
];

export const presetById = (id: PresetId): Preset => PRESETS.find((p) => p.id === id) ?? (PRESETS[0] as Preset);
