import type { CoverageSummary } from "../../backend/core/policy/coverage";
import { C, M, W, type Ctx, newSlide, txt, body, hero } from "../theme";

const STEPS: [string, boolean][] = [
  ["Policy clauses", false],
  ["Model drafts a rule", true],
  ["Code gates", false],
  ["Replay on recorded runs", false],
  ["A person approves", false],
];

/** Policy studio. Only the draft step uses a model. Counts come from the saved drafts, never typed here. */
export function slide12(ctx: Ctx, p: CoverageSummary): void {
  const { reg } = ctx;
  const s = newSlide(ctx, "Rules from the policy, approved by a person.");
  const gap = 0.45;
  const bw = (W - 2 * M - 4 * gap) / 5;
  STEPS.forEach(([name, model], i) => {
    const x = M + i * (bw + gap);
    s.addShape("roundRect", { x, y: 1.75, w: bw, h: 1.3, rectRadius: 0.12, fill: { color: model ? "E8EEFB" : "F4F4F6" }, line: { color: model ? C.blue : C.hair, width: 1 } });
    txt(ctx, s, name, { x: x + 0.15, y: 1.88, w: bw - 0.3, h: 0.7, fontSize: 18, bold: true });
    txt(ctx, s, model ? "MODEL" : "CODE", { x: x + 0.15, y: 2.65, w: bw - 0.3, h: 0.3, fontSize: 12, bold: true, color: model ? C.blue : C.grey });
    if (i < 4) txt(ctx, s, ">", { x: x + bw, y: 2.2, w: gap, h: 0.4, fontSize: 20, bold: true, color: C.grey, align: "center" });
  });

  const cw = (W - 2 * M) / 4;
  const stats: [number, string, string][] = [
    [p.clauses, "clauses", C.ink],
    [p.rule, "with a rule that passed the gates", C.blue],
    [p.no_rule, "no rule, many are definitions", C.ink],
    [p.rejected, "rejected", C.ink],
  ];
  stats.forEach(([n, label, color], i) => {
    const x = M + i * cw;
    hero(ctx, s, reg.n(n), x, 3.3, cw - 0.2, color);
    body(ctx, s, label, x, 4.75, cw - 0.3, 0.7, { fontSize: 18, color: C.grey });
  });

  body(
    ctx, s,
    "Machine gates check structure and replay. Only a person can check meaning. Replay flagged one draft that would have blocked every one of its calls in passing runs. Approved rules are stored and not yet enforced by the live checker.",
    M, 5.6, W - 2 * M, 0.9, { fontSize: 18, color: C.ink },
  );
  body(ctx, s, "Pipeline shape follows NOMOS, IBM ToolGuard and AWS AgentCore Policy.", M, 6.6, W - 2 * M, 0.4, { fontSize: 14 });
}
