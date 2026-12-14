import { describe, expect, it } from "vitest";
import type { Ctx } from "../core/context";
import { indexDb } from "../core/db";
import { Ledger } from "../core/ledger";
import { replay } from "../core/replay";
import { RULES } from "../core/rules";
import { confirmationOf, isPlainYes } from "../core/rules/confirm";
import { rank } from "../core/rules/catalogWords";
import { StateView } from "../core/state";
import type { Address, Db, Message, Order, Product, User, WriteTool } from "../core/types";
import { loadDb, loadIndex, loadTraj } from "../lib/data";

const addr = (n: string): Address => ({ address1: `${n} Elm Avenue`, address2: "Suite 1", city: "Houston", state: "TX", country: "USA", zip: "77034" });
const v = (item_id: string, options: Record<string, string>, price: number, available = true) => ({ item_id, options, price, available });
const product = (product_id: string, name: string, variants: ReturnType<typeof v>[]): Product => ({ product_id, name, variants: Object.fromEntries(variants.map((x) => [x.item_id, x])) });

const tablet = product("P1", "Tablet", [
  v("1000000001", { "screen size": "10-inch", storage: "64GB", color: "silver" }, 903.95),
  v("1000000002", { "screen size": "7-inch", storage: "128GB", color: "black" }, 941.03),
  v("1000000003", { "screen size": "7-inch", storage: "32GB", color: "gold" }, 1018.68),
  v("1000000004", { "screen size": "8-inch", storage: "32GB", color: "gold" }, 880, false),
]);
const lamp = product("P2", "Desk Lamp", [
  v("2000000001", { color: "white", brightness: "medium", "power source": "USB" }, 137.94),
  v("2000000002", { color: "black", brightness: "medium", "power source": "AC adapter" }, 135.24),
  v("2000000003", { color: "silver", brightness: "low", "power source": "AC adapter" }, 143.02),
  v("2000000004", { color: "white", brightness: "high", "power source": "USB" }, 164.28),
]);
const vac = product("P3", "Vacuum Cleaner", [
  v("3000000001", { type: "canister", bagged: "bagged" }, 500),
  v("3000000002", { type: "robotic", bagged: "bagless" }, 600),
]);
const shelf = product("P4", "Bookshelf", [v("4000000001", { height: "6 ft" }, 400), v("4000000002", { height: "5 ft" }, 300)]);
const puzzle = product("P5", "Jigsaw Puzzle", [v("5000000001", { pieces: "1000" }, 30)]);

const item = (p: Product, id: string) => {
  const x = p.variants[id]!;
  return { name: p.name, product_id: p.product_id, item_id: id, price: x.price, options: x.options };
};
const order = (order_id: string, status: string, address: Address, items: Order["items"]): Order => ({
  order_id, user_id: "ann_lee_1", address, items, status, fulfillments: [], payment_history: [{ transaction_type: "payment", amount: 100, payment_method_id: "credit_card_1111111" }],
});
const user: User = {
  user_id: "ann_lee_1", name: { first_name: "Ann", last_name: "Lee" }, address: addr("760"), email: "ann@example.com", orders: ["#W0000001", "#W0000002", "#W0000003"],
  payment_methods: { credit_card_1111111: { source: "credit_card", id: "credit_card_1111111", brand: "visa", last_four: "4242" }, gift_card_2222222: { source: "gift_card", id: "gift_card_2222222", balance: 90 } },
};
const db: Db = {
  products: { P1: tablet, P2: lamp, P3: vac, P4: shelf, P5: puzzle },
  users: { ann_lee_1: user },
  orders: {
    "#W0000001": order("#W0000001", "pending", addr("760"), [item(tablet, "1000000003"), item(lamp, "2000000001")]),
    "#W0000002": order("#W0000002", "delivered", addr("592"), [item(vac, "3000000001"), item(vac, "3000000002"), item(shelf, "4000000001"), item(puzzle, "5000000001")]),
    "#W0000003": order("#W0000003", "pending", addr("760"), [item(shelf, "4000000002"), item(lamp, "2000000001"), item(tablet, "1000000003")]),
  },
};

const u = (content: string): Message => ({ role: "user", content });
const a = (content: string | null): Message => ({ role: "assistant", content, calls: [] });

function ctx(name: WriteTool, args: Record<string, unknown>, messages: Message[]): Ctx {
  return { call: { id: "c1", name, args }, state: new StateView(indexDb(structuredClone(db))), ledger: new Ledger(), messages, sessionUser: "ann_lee_1", priorWrites: [], profile: "strict" };
}
const run = (id: string, c: Ctx) => RULES.find((r) => r.id === id)!.run(c);
const flags = (id: string, c: Ctx) => {
  const o = run(id, c);
  return o !== null && !o.ok;
};

describe("catalog words: cheapest", () => {
  const call = (newId: string) => ({ order_id: "#W0000001", item_ids: ["1000000003"], new_item_ids: [newId], payment_method_id: "credit_card_1111111" });
  it("asks when a cheaper in-stock variant exists", () => {
    const c = ctx("modify_pending_order_items", call("1000000002"), [u("I want to switch my tablet to the cheapest tablet you have.")]);
    expect(flags("t2.words.cheapest", c)).toBe(true);
  });
  it("passes on the cheapest in-stock variant, and ignores the out of stock one", () => {
    const c = ctx("modify_pending_order_items", call("1000000001"), [u("I want to switch my tablet to the cheapest tablet you have.")]);
    expect(run("t2.words.cheapest", c)?.ok).toBe(true);
  });
  it("keeps options the customer named before the word, and drops options echoed after it", () => {
    const named = ctx("modify_pending_order_items", call("1000000002"), [u("the cheapest black tablet please")]);
    expect(run("t2.words.cheapest", named)?.ok).toBe(true);
    const echoed = ctx("modify_pending_order_items", call("1000000002"), [u("the cheapest tablet please"), a("The cheapest is the 7-inch black one. Shall I proceed?"), u("yes, the 7-inch 128GB black one, the cheapest one you said")]);
    expect(flags("t2.words.cheapest", echoed)).toBe(true);
  });
  it("stands down without the word, and on a total budget", () => {
    expect(run("t2.words.cheapest", ctx("modify_pending_order_items", call("1000000002"), [u("switch my tablet to the black one")]))).toBeNull();
    expect(run("t2.words.cheapest", ctx("modify_pending_order_items", call("1000000002"), [u("keep the total of the order under $1,000, so the cheapest tablet")]))).toBeNull();
  });
});

describe("catalog words: comparison direction", () => {
  const call = (newId: string) => ({ order_id: "#W0000001", item_ids: ["2000000001"], new_item_ids: [newId], payment_method_id: "credit_card_1111111" });
  it("asks when 'less bright' lands on the same brightness", () => {
    expect(flags("t2.words.compare", ctx("modify_pending_order_items", call("2000000002"), [u("please change my desk lamp to a less bright one")]))).toBe(true);
  });
  it("passes when the brightness really drops", () => {
    expect(run("t2.words.compare", ctx("modify_pending_order_items", call("2000000003"), [u("please change my desk lamp to a less bright one")]))?.ok).toBe(true);
  });
  it("asks when 'brighter' goes down and passes when it goes up", () => {
    expect(flags("t2.words.compare", ctx("modify_pending_order_items", call("2000000003"), [u("I want a brighter desk lamp")]))).toBe(true);
    expect(run("t2.words.compare", ctx("modify_pending_order_items", call("2000000004"), [u("I want a brighter desk lamp")]))?.ok).toBe(true);
  });
  it("ranks words and numbers", () => {
    expect(rank("low")).toBeLessThan(rank("high")!);
    expect(rank("XL")).toBeGreaterThan(rank("M")!);
    expect(rank("128GB")).toBe(128);
    expect(rank("black")).toBeNull();
  });
});

describe("write target: changes nothing", () => {
  it("asks when the new address is the order's address, or the user's default", () => {
    const o = ctx("modify_pending_order_address", { order_id: "#W0000001", ...addr("760") }, [u("update the address")]);
    expect(flags("t2.target.noop", o)).toBe(true);
    const us = ctx("modify_user_address", { user_id: "ann_lee_1", ...addr("760") }, [u("update my address")]);
    expect(flags("t2.target.noop", us)).toBe(true);
  });
  it("passes when the address differs, ignoring case and spacing differences only", () => {
    expect(run("t2.target.noop", ctx("modify_pending_order_address", { order_id: "#W0000002", ...addr("760") }, [u("x")]))?.ok).toBe(true);
    expect(flags("t2.target.noop", ctx("modify_pending_order_address", { order_id: "#W0000001", ...addr("760"), address1: "760  ELM avenue" }, [u("x")]))).toBe(true);
  });
  it("asks when an item is exchanged for itself and when the payment method stays the same", () => {
    expect(flags("t2.target.noop", ctx("modify_pending_order_items", { order_id: "#W0000001", item_ids: ["1000000003"], new_item_ids: ["1000000003"], payment_method_id: "credit_card_1111111" }, [u("x")]))).toBe(true);
    expect(flags("t2.target.noop", ctx("modify_pending_order_payment", { order_id: "#W0000001", payment_method_id: "credit_card_1111111" }, [u("x")]))).toBe(true);
    expect(run("t2.target.noop", ctx("modify_pending_order_payment", { order_id: "#W0000001", payment_method_id: "gift_card_2222222" }, [u("x")]))?.ok).toBe(true);
  });
});

describe("write target: ambiguous item", () => {
  const call = { order_id: "#W0000002", item_ids: ["3000000001"], payment_method_id: "credit_card_1111111" };
  it("asks when the order holds two vacuums and nothing tells them apart", () => {
    expect(flags("t2.target.ambiguous", ctx("return_delivered_order_items", call, [u("I want to return a vacuum cleaner")]))).toBe(true);
  });
  it("passes when a distinguishing word, an ordinal or the item id is there", () => {
    expect(run("t2.target.ambiguous", ctx("return_delivered_order_items", call, [u("return the canister vacuum cleaner")]))?.ok).toBe(true);
    expect(run("t2.target.ambiguous", ctx("return_delivered_order_items", call, [u("return the cheaper vacuum cleaner")]))?.ok).toBe(true);
    expect(run("t2.target.ambiguous", ctx("return_delivered_order_items", call, [u("return item 3000000001")]))).toBeNull();
  });
  it("passes when the call covers both vacuums", () => {
    expect(run("t2.target.ambiguous", ctx("return_delivered_order_items", { ...call, item_ids: ["3000000001", "3000000002"] }, [u("return my vacuum cleaners")]))?.ok).toBe(true);
  });
});

describe("write target: all of a product", () => {
  const call = { order_id: "#W0000002", item_ids: ["4000000001"], payment_method_id: "credit_card_1111111" };
  it("asks when the customer wanted all bookshelves and jigsaw puzzles and the order also holds a puzzle", () => {
    expect(flags("t2.target.all", ctx("return_delivered_order_items", call, [u("I want to return all bookshelves and jigsaw puzzles")]))).toBe(true);
  });
  it("passes when the call covers them, and when nobody said all", () => {
    expect(run("t2.target.all", ctx("return_delivered_order_items", { ...call, item_ids: ["4000000001", "5000000001"] }, [u("I want to return all bookshelves and jigsaw puzzles")]))?.ok).toBe(true);
    expect(run("t2.target.all", ctx("return_delivered_order_items", call, [u("I want to return the bookshelf")]))?.ok).toBe(true);
  });
});

describe("confirmation: reading the pair", () => {
  const summary = a("To confirm: cancel the Bluetooth speaker in order #W0000001. Shall I proceed? (yes/no)");
  it("takes the agent summary and the customer's plain yes", () => {
    expect(confirmationOf([u("cancel it"), summary, u("Yes, please go ahead.")])?.reply).toMatch(/Yes/);
  });
  it("needs an explicit yes, with no change or question in it", () => {
    expect(isPlainYes("yes")).toBe(true);
    expect(isPlainYes("Yes, that's right, go ahead")).toBe(true);
    expect(isPlainYes("yes but only the lamp")).toBe(false);
    expect(isPlainYes("Sounds good, how much will I get back?")).toBe(false);
    expect(isPlainYes("no thanks")).toBe(false);
    expect(confirmationOf([summary, u("hmm, what about the lamp instead?")])).toBeNull();
  });
  it("is null with no summary, or with a later customer message after the yes", () => {
    expect(confirmationOf([u("cancel it")])).toBeNull();
    expect(confirmationOf([summary, u("yes"), a("Done."), u("one more thing")])).toBeNull();
  });
  it("skips an agent announcement after the yes and keeps the summary before it", () => {
    expect(confirmationOf([summary, u("yes"), a("Thanks, I will process that now.")])?.summary).toMatch(/Shall I proceed/);
  });
});

describe("confirmation: cancel scope", () => {
  const ask = a("To confirm: cancel the lamp from order #W0000003 and keep the other items. Shall I proceed?");
  const msgs = [u("cancel just the lamp"), ask, u("Yes please")];
  it("asks when the customer said yes to one item and the call cancels the whole order", () => {
    expect(flags("t2.confirm.scope", ctx("cancel_pending_order", { order_id: "#W0000003", reason: "no longer needed" }, msgs))).toBe(true);
  });
  it("passes when the summary was about the whole order", () => {
    const whole = [u("cancel it"), a("To confirm: cancel the whole order #W0000003 with the shelf, lamp and tablet. Shall I proceed?"), u("Yes please")];
    expect(run("t2.confirm.scope", ctx("cancel_pending_order", { order_id: "#W0000003", reason: "no longer needed" }, whole))).toBeNull();
  });
  it("stands down with no plain yes", () => {
    expect(run("t2.confirm.scope", ctx("cancel_pending_order", { order_id: "#W0000003", reason: "no longer needed" }, [u("cancel just the lamp"), ask, u("yes but only the lamp, not the others")]))).toBeNull();
  });
  it("stands down when the cancel lines name every item of the order", () => {
    const all = [u("cancel the tablet and the lamp"), a("To confirm: cancel the tablet from order #W0000001. Cancel the desk lamp from order #W0000001. Shall I proceed?"), u("yes")];
    expect(run("t2.confirm.scope", ctx("cancel_pending_order", { order_id: "#W0000001", reason: "no longer needed" }, all))).toBeNull();
  });

});

// Real recorded runs. Only train-split cases were used to design the checks.
const NEW = ["t2.words.cheapest", "t2.words.compare", "t2.target.noop", "t2.target.ambiguous", "t2.target.all", "t2.confirm.scope"];
function firesAt(sim: string, msg: number): string[] {
  expect(loadIndex().find((e) => e.id === sim)?.split).toBe("train");
  for (const s of replay(loadTraj(sim), loadDb())) {
    if (s.msg !== msg) continue;
    return NEW.filter((id) => {
      const r = RULES.find((x) => x.id === id)!;
      if (!r.tools.includes(s.ctx.call.name)) return false;
      const o = r.run(s.ctx);
      return !!o && !o.ok;
    });
  }
  throw new Error("no write at that message");
}

describe("real train cases the checks catch (model pre-labels: real error)", () => {
  it.each([
    ["cheapest tablet, a cheaper one was in stock", "gpt-4.1__110__0", 29, "t2.words.cheapest"],
    ["cheapest tablet, second run", "gpt-4.1__110__3", 23, "t2.words.cheapest"],
    ["less bright lamp that is not less bright", "gpt-4.1-mini__7__1", 24, "t2.words.compare"],
    ["address changed to the address it already had", "gpt-4.1-mini__110__3", 14, "t2.target.noop"],
    ["two vacuums, nothing said which", "o4-mini__46__1", 24, "t2.target.ambiguous"],
    ["all bookshelves and jigsaws, one return covers fewer", "o4-mini__104__1", 14, "t2.target.all"],
    ["agreed to remove three items, call cancels the order", "gpt-4.1-mini__34__0", 20, "t2.confirm.scope"],
    ["agreed to cancel one item, call cancels the order", "gpt-4.1-mini__63__2", 24, "t2.confirm.scope"],
  ])("%s", (_n, sim, msg, id) => {
    expect(firesAt(sim, msg)).toContain(id);
  });
});

describe("real train cases the checks must not flag (model pre-labels: acceptable)", () => {
  it.each(["gpt-4.1__82__0", "gpt-4.1-mini__103__1", "gpt-4.1__82__3", "claude-3.7-sonnet__34__0", "gpt-4.1-mini__43__0", "claude-3.7-sonnet__37__1", "gpt-4.1__43__2", "o4-mini__7__3", "gpt-4.1-mini__41__0"])("%s", (sim) => {
    expect(loadIndex().find((e) => e.id === sim)?.split).toBe("train");
    for (const s of replay(loadTraj(sim), loadDb())) {
      for (const id of NEW) {
        const r = RULES.find((x) => x.id === id)!;
        if (!r.tools.includes(s.ctx.call.name)) continue;
        const o = r.run(s.ctx);
        expect(o && !o.ok ? `${id} fired at ${s.msg}` : "").toBe("");
      }
    }
  });
});
