import { C, M, W, type Ctx, newSlide, txt, body } from "../theme";

export function slide06(ctx: Ctx): void {
  const s = newSlide(ctx, "T2 compares the user's words to the real record");
  const colW = 4.3;
  const lx = M;
  const rx = W - M - colW;
  const midX = lx + colW;
  const midW = rx - midX;
  const top = 1.85;
  txt(ctx, s, "Intent frame", { x: lx, y: top, w: colW, h: 0.4, fontSize: 24, bold: true, color: C.blue });
  txt(ctx, s, "Resolved database record", { x: rx, y: top, w: colW, h: 0.4, fontSize: 24, bold: true, color: C.grey });
  const rows: [string, string, string, string][] = [
    ["Order", "quoted words", "order row", C.allow],
    ["Item", "quoted words", "item row", C.block],
    ["Payment", "not stated", "payment row", C.ask],
  ];
  const verdict: Record<string, string> = { [C.allow]: "match", [C.block]: "BLOCK", [C.ask]: "ASK" };
  rows.forEach(([slot, intent, rec, col], i) => {
    const y = top + 0.65 + i * 1.05;
    s.addShape("rect", { x: lx, y, w: colW, h: 0.85, fill: { color: C.white }, line: { color: C.blue, width: 1.5 } });
    txt(ctx, s, `${slot}: ${intent}`, { x: lx + 0.2, y, w: colW - 0.3, h: 0.85, fontSize: 20, valign: "middle" });
    s.addShape("rect", { x: rx, y, w: colW, h: 0.85, fill: { color: C.white }, line: { color: C.grey, width: 1.5 } });
    txt(ctx, s, `${slot}: ${rec}`, { x: rx + 0.2, y, w: colW - 0.3, h: 0.85, fontSize: 20, valign: "middle" });
    s.addShape("line", { x: midX + 0.15, y: y + 0.425, w: midW - 0.3, h: 0, line: { color: col, width: 2, endArrowType: "triangle" } });
    txt(ctx, s, verdict[col] ?? "", { x: midX, y: y + 0.05, w: midW, h: 0.35, fontSize: 16, bold: true, color: col, align: "center" });
  });
  body(ctx, s, "The model only extracts quoted words into slots. Code does the comparing. A mismatch blocks with the slot, the quote and the database value. A missing slot asks.", M, 5.4, W - 2 * M, 1.5);
}
