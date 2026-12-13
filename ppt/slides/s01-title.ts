import { C, M, W, type Ctx, txt, body } from "../theme";

export function slide01(ctx: Ctx): void {
  const s = ctx.pptx.addSlide();
  s.background = { color: C.white };
  txt(ctx, s, "Aegis", { x: M, y: 1.6, w: W - 2 * M, h: 1.6, fontSize: 96, bold: true });
  txt(ctx, s, "Check the agent's call before it runs.", { x: M, y: 3.4, w: W - 2 * M, h: 0.9, fontSize: 40 });
  body(ctx, s, "teamMeowMan, Problem 9", M, 5.2, 8, 0.5);
  body(ctx, s, "Catching an agent before it acts on a bad idea", M, 5.8, 10, 0.5);
  if (ctx.sample) {
    txt(ctx, s, "SAMPLE", { x: W - 3.0, y: 0.2, w: 2.4, h: 0.5, fontSize: 24, bold: true, color: C.block, align: "right" });
    txt(ctx, s, "SAMPLE DATA, NOT RESULTS", { x: M, y: 6.95, w: 6, h: 0.35, fontSize: 14, bold: true, color: C.block });
  }
}
