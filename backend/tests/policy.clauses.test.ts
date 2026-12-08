import { describe, expect, it } from "vitest";
import { splitPolicy } from "../core/policy/clauses";

const MD = `# Title

Intro sentence one. Intro sentence two, e.g. with an abbreviation.

## Cancel order

- **Bold bullet** here.
- Second bullet.

An order can only be cancelled if pending. Say 'GO NOW. PLEASE WAIT.' to the user.
`;

describe("clause splitting", () => {
  const cs = splitPolicy(MD);

  it("splits paragraphs into sentences and keeps each bullet whole", () => {
    expect(cs.map((c) => c.text)).toEqual([
      "Intro sentence one.",
      "Intro sentence two, e.g. with an abbreviation.",
      "Bold bullet here.",
      "Second bullet.",
      "An order can only be cancelled if pending.",
      "Say 'GO NOW. PLEASE WAIT.' to the user.",
    ]);
    expect(cs.map((c) => c.kind)).toEqual(["sentence", "sentence", "bullet", "bullet", "sentence", "sentence"]);
  });

  it("records the section and source line", () => {
    expect(cs[0]!.section).toBe("Title");
    expect(cs[2]!.section).toBe("Cancel order");
    expect(cs[2]!.line).toBe(7);
  });

  it("gives stable unique ids that survive edits elsewhere", () => {
    expect(new Set(cs.map((c) => c.id)).size).toBe(cs.length);
    const edited = splitPolicy(MD.replace("Intro sentence one.", "Changed."));
    expect(edited.find((c) => c.text === "Second bullet.")!.id).toBe(cs.find((c) => c.text === "Second bullet.")!.id);
  });

  it("splits the real retail policy without losing or duplicating ids", () => {
    const real = splitPolicy(require("node:fs").readFileSync("data/policy/retail-policy.md", "utf8"));
    expect(real.length).toBeGreaterThan(60);
    expect(new Set(real.map((c) => c.id)).size).toBe(real.length);
    expect(real.some((c) => c.text.startsWith("An order can only be cancelled if its status is 'pending'"))).toBe(true);
  });
});
