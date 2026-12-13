import type { ResultsFile } from "../../backend/core/results";
import { C, M, W, type Ctx, newSlide, body, hero } from "../theme";

export function slide07(ctx: Ctx, r: ResultsFile): void {
  const { reg } = ctx;
  const s = newSlide(ctx, "The check costs microseconds, not model calls");
  const l = r.latency;
  const cw = (W - 2 * M) / 3;
  const items: [string, number][] = [["p50", l.p50Us], ["p95", l.p95Us], ["p99", l.p99Us]];
  items.forEach(([k, v], i) => {
    const x = M + i * cw;
    hero(ctx, s, reg.us(v), x, 2.1, cw - 0.2, i === 0 ? C.blue : C.ink);
    body(ctx, s, `${k}, microseconds`, x, 3.8, cw - 0.2, 0.5, { color: C.ink });
  });
  body(ctx, s, `Measured over ${reg.n(l.n)} verify() calls. Reads never reach a model, and a model only extracts quoted words.`, M, 5.2, W - 2 * M - 1, 1.3);
}
