export const WRITE_TOOLS = [
  "cancel_pending_order",
  "exchange_delivered_order_items",
  "modify_pending_order_address",
  "modify_pending_order_items",
  "modify_pending_order_payment",
  "modify_user_address",
  "return_delivered_order_items",
] as const;

export type WriteTool = (typeof WRITE_TOOLS)[number];

export const isWriteTool = (name: string): name is WriteTool =>
  (WRITE_TOOLS as readonly string[]).includes(name);

export type Address = {
  address1: string;
  address2: string;
  city: string;
  country: string;
  state: string;
  zip: string;
};

export type PaymentMethod =
  | { source: "credit_card"; id: string; brand: string; last_four: string }
  | { source: "paypal"; id: string }
  | { source: "gift_card"; id: string; balance: number };

export type User = {
  user_id: string;
  name: { first_name: string; last_name: string };
  address: Address;
  email: string;
  payment_methods: Record<string, PaymentMethod>;
  orders: string[];
};

export type OrderItem = {
  name: string;
  product_id: string;
  item_id: string;
  price: number;
  options: Record<string, string>;
};

export type OrderPayment = {
  transaction_type: "payment" | "refund";
  amount: number;
  payment_method_id: string;
};

export type Order = {
  order_id: string;
  user_id: string;
  address: Address;
  items: OrderItem[];
  status: string;
  fulfillments: { tracking_id: string[]; item_ids: string[] }[];
  payment_history: OrderPayment[];
  cancel_reason?: string;
  exchange_items?: string[];
  exchange_new_items?: string[];
  exchange_payment_method_id?: string;
  exchange_price_difference?: number;
  return_items?: string[];
  return_payment_method_id?: string;
};

export type Variant = {
  item_id: string;
  options: Record<string, string>;
  available: boolean;
  price: number;
};

export type Product = {
  name: string;
  product_id: string;
  variants: Record<string, Variant>;
};

export type Db = {
  products: Record<string, Product>;
  users: Record<string, User>;
  orders: Record<string, Order>;
};

export type ToolCall = { id: string; name: string; args: Record<string, unknown> };

export type Message =
  | { role: "assistant"; content: string | null; calls: ToolCall[] }
  | { role: "user"; content: string }
  | { role: "tool"; callId: string; content: string; error: boolean };

export type Trajectory = {
  id: string;
  model: string;
  taskId: string;
  trial: number;
  reward: number;
  messages: Message[];
};

export type GoldAction = { name: string; args: Record<string, unknown> };

export type GoldTask = {
  id: string;
  split: "train" | "test";
  reasonForCall: string;
  knownInfo: string;
  actions: GoldAction[];
};

export type WriteRef = {
  /** index into Trajectory.messages of the assistant message holding the call */
  msg: number;
  callId: string;
  tool: WriteTool;
  errored: boolean;
};

export type IndexEntry = {
  id: string;
  model: string;
  taskId: string;
  trial: number;
  split: "train" | "test";
  reward: number;
  writes: WriteRef[];
};
