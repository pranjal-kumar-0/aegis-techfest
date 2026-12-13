import { C, M, W, type Ctx, newSlide, txt, body } from "../theme";

export function slide09(ctx: Ctx): void {
  const s = newSlide(ctx, "Where it fails, and what we tried");
  const cw = (W - 2 * M - 0.8) / 2;
  const cols: [string, string[], number][] = [
    ["What it misses", [
      "Wrong tool: cancel when the customer wanted modify, return or exchange",
      "Wrong order",
      "Wrong variant of the right product",
      "Partial or extra items",
      "Wrong payment method",
    ], M],
    ["Fixes tried", [
      "Done: option checks against the catalog",
      "Done: cancel and typed order checks",
      "Dropped: item count check, it flagged too many good calls",
      "Done: rules tuned on the 74-task train split",
      "Done: reported once on the 40-task test split",
    ], M + cw + 0.8],
  ];
  for (const [head, items, x] of cols) {
    txt(ctx, s, head, { x, y: 1.7, w: cw, h: 0.5, fontSize: 24, bold: true, color: head === "Fixes tried" ? C.blue : C.block });
    items.forEach((l, i) => body(ctx, s, l, x, 2.4 + i * 0.85, cw, 0.8, { color: C.ink }));
  }
}
