import { C, M, W, type Ctx, newSlide, txt, body } from "../theme";

export function slide04(ctx: Ctx): void {
  const s = newSlide(ctx, "Provenance alone is not enough");
  body(ctx, s, "A wrong ID can be owned by the user, shown to the user, and confirmed by the user. Every call has to answer three questions.", M, 1.6, W - 2 * M - 1, 1.4, { color: C.grey });
  const qs: [string, string, string][] = [
    ["Is it legal?", "Schema, existence, state, ownership.", C.blue],
    ["Where did it come from?", "Was the ID read from this user's data.", C.ask],
    ["Is it what the user meant?", "Resolved record against stated intent.", C.allow],
  ];
  const bw = (W - 2 * M - 1.0) / 3;
  qs.forEach(([q, d, col], i) => {
    const x = M + i * (bw + 0.5);
    s.addShape("rect", { x, y: 3.5, w: bw, h: 0.09, fill: { color: col }, line: { color: col, width: 0 } });
    txt(ctx, s, q, { x, y: 3.8, w: bw, h: 1.0, fontSize: 32, bold: true });
    body(ctx, s, d, x, 5.0, bw, 1.3);
  });
}
