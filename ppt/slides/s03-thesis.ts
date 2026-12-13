import type { RealFailuresFile } from "../../backend/core/realFailures";
import { C, M, W, type Ctx, newSlide, txt } from "../theme";

export function slide03(ctx: Ctx, real: RealFailuresFile): void {
  const { reg } = ctx;
  const s = newSlide(ctx, "Valid under policy. Not what they asked.");
  const lines = [
    "Turning written policy into tool-call rules is close to solved.",
    "The remaining risk is a write that is valid under policy but is not what the customer asked for.",
    `Aegis checks every write against the customer's own quoted words, and on ${reg.n(real.meta.runs)} real tau2 runs we measure how much of that it catches and what it costs in false asks.`,
  ];
  lines.forEach((l, i) => txt(ctx, s, l, { x: M, y: 1.8 + i * 1.6, w: W - 2 * M, h: 1.4, fontSize: 28, color: i === 2 ? C.blue : C.ink }));
}
