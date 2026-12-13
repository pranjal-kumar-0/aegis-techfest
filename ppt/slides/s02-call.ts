import { C, M, W, type Ctx, newSlide, txt, body, rule } from "../theme";

export function slide02(ctx: Ctx): void {
  const s = newSlide(ctx, "The tool said success. The write was still wrong.");
  const top = 2.2;
  const bw = (W - 2 * M - 1.0) / 3;
  const boxes: [string, string, string][] = [
    ["Agent call", "A valid write with real arguments.", C.blue],
    ["Database record", "The row those arguments point to.", C.grey],
    ["What the user said", "The words that picked the row.", C.ink],
  ];
  boxes.forEach(([h, t, col], i) => {
    const x = M + i * (bw + 0.5);
    s.addShape("rect", { x, y: top, w: bw, h: 2.6, fill: { color: C.white }, line: { color: C.hair, width: 1.5 } });
    s.addShape("rect", { x, y: top, w: 0.09, h: 2.6, fill: { color: col }, line: { color: col, width: 0 } });
    txt(ctx, s, h, { x: x + 0.3, y: top + 0.3, w: bw - 0.5, h: 0.5, fontSize: 24, bold: true, color: col });
    txt(ctx, s, t, { x: x + 0.3, y: top + 1.0, w: bw - 0.5, h: 1.4, fontSize: 24 });
  });
  rule(s, M, 5.3, W - 2 * M);
  body(ctx, s, "The IDs exist and belong to the user. Nothing in the call is malformed. The record just is not the one the user meant.", M, 5.55, W - 2 * M, 1.2);
}
