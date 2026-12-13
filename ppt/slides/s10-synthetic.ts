import type { SystemName, MutationType, ResultsFile } from "../../backend/core/results";
import { C, FONT, M, W, type Ctx, newSlide, txt, table, type Cell } from "../theme";

const MUT: Record<MutationType, string> = {
  made_up_id: "Made up ID",
  other_user_record: "Other user's record",
  wrong_state: "Wrong state",
  changed_value: "Changed value",
  same_user_swap: "Same user swap",
  identity_exchange: "Identity exchange",
};
const SYS: [SystemName, string, string][] = [
  ["no_guard", "No guard", C.hair],
  ["tool_checks", "Tool checks", C.grey],
  ["aegis_t0_t1", "Aegis T0 T1", C.blue],
  ["aegis_full", "Aegis full", C.ink],
];

export function slide10(ctx: Ctx, r: ResultsFile): void {
  const { reg } = ctx;
  const s = newSlide(ctx, "Synthetic edits, not real mistakes: recall by edit type");
  const labels = r.synthetic.map((x) => MUT[x.mutation]);
  labels.forEach((l) => reg.text(l));
  SYS.forEach(([, l]) => reg.text(l));
  const data = SYS.map(([k, name]) => ({
    name,
    labels,
    values: r.synthetic.map((x) => reg.raw(x.recall[k].est)),
  }));
  s.addChart(ctx.pptx.ChartType.bar, data, {
    x: M - 0.1, y: 1.7, w: 7.4, h: 5.0,
    barDir: "col", barGrouping: "clustered", barGapWidthPct: 60,
    chartColors: SYS.map(([, , c]) => c),
    valAxisMinVal: 0, valAxisMaxVal: 1, valAxisLabelFormatCode: "0%", valAxisMajorUnit: 0.25,
    valAxisLabelFontFace: FONT, valAxisLabelFontSize: 12, valAxisLabelColor: C.grey,
    catAxisLabelFontFace: FONT, catAxisLabelFontSize: 11, catAxisLabelColor: C.ink,
    valGridLine: { color: C.hair, size: 1 }, catGridLine: { style: "none" },
    showLegend: true, legendPos: "t", legendFontFace: FONT, legendFontSize: 14, legendColor: C.ink,
    showValue: false,
  });
  const tx = 8.5;
  txt(ctx, s, "Aegis full, recall with interval", { x: tx, y: 1.75, w: W - tx - M, h: 0.4, fontSize: 16, bold: true, color: C.grey });
  const rows: Cell[][] = [[{ text: "Mutation" }, { text: "Est", o: { align: "right" } }, { text: "Lo", o: { align: "right" } }, { text: "Hi", o: { align: "right" } }]];
  for (const x of r.synthetic) {
    const i = x.recall.aegis_full;
    rows.push([
      { text: MUT[x.mutation] },
      { text: reg.pct(i.est), o: { align: "right", bold: true } },
      { text: reg.pct(i.lo), o: { align: "right" } },
      { text: reg.pct(i.hi), o: { align: "right" } },
    ]);
  }
  rows.forEach((row) => row.forEach((c) => { c.o = { fontSize: 14, ...c.o }; }));
  table(ctx, s, rows, { x: tx, y: 2.25, w: W - tx - M, colW: [1.7, 0.9, 0.9, 0.9] , rowH: 0.5 });
}
