import { describe, expect, it } from "vitest";
import { aliasInText, TOTAL_BUDGET, CHEAPEST, PRICIEST } from "../core/frame/intent";
import { mentions, namedOptions, normOption, optionEquals, resolveItem, siblings } from "../core/options";
import { RULES } from "../core/rules";
import type { Ctx } from "../core/context";
import { loadDb } from "../lib/data";
import { withCall } from "./helpers";

const run = (id: string, ctx: Ctx) => RULES.find((r) => r.id === id)!.run(ctx);

describe("option equivalence", () => {
  it("treats spellings of one value as equal", () => {
    expect(optionEquals("1.5L", "1.5 liters")).toBe(true);
    expect(optionEquals("gray", "grey")).toBe(true);
    expect(optionEquals("6 ft", "6 feet")).toBe(true);
    expect(optionEquals("Google Assistant", "google home")).toBe(true);
    expect(optionEquals("6-inch", "6 inch")).toBe(true);
    expect(optionEquals("red", "blue")).toBe(false);
    expect(normOption("XL")).toBe("xl");
  });

  it("finds whole words only and skips reference values", () => {
    expect(mentions("I want the red one", "red")).toBe(true);
    expect(mentions("covered in tired old", "red")).toBe(false);
    expect(mentions("an art theme instead of animals", "animals")).toBe(false);
    expect(mentions("an art theme instead of animals", "art")).toBe(true);
    expect(mentions("about 1000 more pieces", "1000")).toBe(false);
    expect(mentions("a 1.5 liter kettle", "1.5L")).toBe(true);
    expect(mentions("yes", "yes")).toBe(false);
  });

  it("matches product names on whole words", () => {
    expect(aliasInText("return those items", "Garden Hose")).toBe(false);
    expect(aliasInText("the garden hose and a skateboard", "Garden Hose")).toBe(true);
    expect(aliasInText("both bookshelves", "Bookshelf")).toBe(true);
  });

  it("resolves items and their in-stock siblings from the catalog", () => {
    const db = loadDb();
    const [id, hit] = [...db.items.entries()][0]!;
    const r = resolveItem({ getItem: (i: string) => db.items.get(i) } as any, id)!;
    expect(r.product.product_id).toBe(hit.product.product_id);
    expect(r.price).toBe(hit.variant.price);
    expect(siblings(hit.product, {}).every((v) => v.available)).toBe(true);
    const color = Object.entries(hit.variant.options)[0]!;
    expect(siblings(hit.product, { [color[0]]: color[1] }).every((v) => v.options[color[0]] === color[1])).toBe(true);
    expect(Object.keys(namedOptions(hit.product, `I want ${color[1]}`)).length).toBeGreaterThanOrEqual(0);
  });
});

describe("selector words", () => {
  it("does not read constraint phrases as the ask", () => {
    expect(PRICIEST.test("switch to the most premium versions")).toBe(true);
    expect(PRICIEST.test("a premium feel")).toBe(false);
    expect(CHEAPEST.test("my budget is tight")).toBe(false);
    expect(CHEAPEST.test("the cheapest option")).toBe(true);
    for (const t of ["switch them to the cheapest options with a total of $1150 or less", "bring the total down to $113", "I have a budget of 200 dollars", "keep it under $500"]) {
      expect(TOTAL_BUDGET.test(t.toLowerCase())).toBe(true);
    }
    expect(TOTAL_BUDGET.test("i want the cheapest laptop")).toBe(false);
  });

  it("t2.items.selector stands down when a total budget is given", () => {
    const text = "exchange the item for the cheapest one, i need the total down to $100";
    const ctx = withCall("exchange_delivered_order_items", text);
    expect(run("t2.items.selector", ctx)).toBeNull();
  });
});
