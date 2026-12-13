import type { RealFailuresFile } from "../../backend/core/realFailures";
import type { CleanFile } from "../../backend/core/cleanTasks";
import { C, M, W, type Ctx, newSlide, body, hero, ivText } from "../theme";

export function slide08(ctx: Ctx, d: RealFailuresFile, clean: CleanFile): void {
  const { reg } = ctx;
  const m = d.summary;
  const c = clean.views.excludeAllFixed;
  const s = newSlide(ctx, `On clean tasks, Aegis flags ${reg.pct(c.caught.est)} of wrong writes.`);
  const cw = (W - 2 * M - 0.8) / 2;
  const cols = [
    { x: M, label: "Wrong writes flagged, clean tasks", i: c.caught, color: C.allow, note: `${reg.n(c.tasks)} tasks, ${reg.n(c.wrongRuns)} wrong-write runs. It misses ${reg.pct(c.missed.est)}.` },
    { x: M + cw + 0.8, label: "Passing runs with an ASK or BLOCK, clean tasks", i: c.passingFlagged, color: C.ask, note: `${reg.n(c.passingFlagged.n)} passing runs` },
  ];
  for (const col of cols) {
    body(ctx, s, col.label, col.x, 1.6, cw, 0.5, { fontSize: 22, bold: true, color: C.ink });
    hero(ctx, s, reg.pct(col.i.est), col.x, 2.1, cw, col.color);
    body(ctx, s, `95% interval ${ivText(ctx, col.i)}`, col.x, 3.6, cw, 0.4, { fontSize: 20, color: C.ink });
    body(ctx, s, col.note, col.x, 4.0, cw, 0.4, { fontSize: 18 });
  }
  body(
    ctx,
    s,
    `All ${reg.n(clean.views.all.tasks)} tasks: ${reg.pct(m.caught.est)} of ${reg.n(m.wrong.n)} wrong-write runs flagged (95% interval ${ivText(ctx, m.caught)}), ${reg.n(m.wrong.rules)} by rules and ${reg.n(m.wrong.intent)} by the intent check. Passing runs flagged: ${reg.pct(m.falseFlag.runs.est)} (${ivText(ctx, m.falseFlag.runs)}).`,
    M, 4.75, W - 2 * M, 0.9, { fontSize: 20, color: C.ink },
  );
  body(ctx, s, "Clean tasks are those not changed in the corrected benchmark file. On cleaner tasks the catch rate is lower than on all tasks, but the intervals overlap. Rules add almost nothing on real failures. The intent check is where the catch comes from. False flags are the cost.", M, 5.6, W - 2 * M, 0.8, { fontSize: 18, color: C.ink });
  const reader =
    d.meta.primary === "lexical"
      ? `headline uses the word-matching reader because the language model replay is only ${reg.pct(d.meta.frameCoverage)} cached`
      : "headline uses the language model reader";
  body(ctx, s, `Wrong means differs from the benchmark's expected action. Gold is not always right. Not hand labelled. ${reader.charAt(0).toUpperCase()}${reader.slice(1)}.`, M, 6.4, W - 2 * M, 0.7, { fontSize: 14 });
}
