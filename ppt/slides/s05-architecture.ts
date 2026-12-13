import { C, M, W, type Ctx, newSlide, txt, table, type Cell } from "../theme";

const TIERS: [string, string][] = [
  ["0", "Schema and existence"],
  ["1", "State and ownership"],
  ["2", "Intent against record"],
  ["3", "Ask the user"],
];

export function slide05(ctx: Ctx, r: import("../../backend/core/results").ResultsFile): void {
  const { reg } = ctx;
  const s = newSlide(ctx, "Four tiers decide in code, cheapest first");
  const d = r.real.all.decidedAt;
  txt(ctx, s, "Calls decided per tier", { x: M, y: 1.75, w: 5.6, h: 0.4, fontSize: 24, bold: true, color: C.grey });
  const g: Cell[][] = [[
    { text: "Tier" }, { text: "Allow", o: { align: "right" } }, { text: "Ask", o: { align: "right" } }, { text: "Block", o: { align: "right" } },
  ]];
  for (const [k, label] of TIERS) {
    const t = d[k as "0" | "1" | "2" | "3"];
    g.push([
      { text: `T${k} ${label}`, o: { fontSize: 16 } },
      { text: reg.n(t.allow), o: { align: "right", color: C.allow, bold: true } },
      { text: reg.n(t.ask), o: { align: "right", color: C.ask, bold: true } },
      { text: reg.n(t.block), o: { align: "right", color: C.block, bold: true } },
    ]);
  }
  g.forEach((row, i) => row.forEach((c) => { c.o = { fontSize: i === 0 ? 16 : 24, ...c.o }; }));
  table(ctx, s, g, { x: M, y: 2.3, w: 5.9, colW: [2.9, 1.0, 1.0, 1.0], rowH: 0.8 });

  const mx = 7.2;
  txt(ctx, s, "Same idea as a pre-trade risk check", { x: mx, y: 1.75, w: W - mx - M, h: 0.4, fontSize: 24, bold: true, color: C.grey });
  const map: [string, string][] = [
    ["Fat finger and price band", "T0 schema, T1 state rules"],
    ["Account and position limits", "T1 ownership, balance"],
    ["Order matches trader intent", "T2 record vs user intent"],
    ["Kill switch, approval", "T3 ask or escalate"],
    ["Reject message", "Reason returned to agent"],
    ["Latency budget", "Percentiles of verify()"],
    ["False rejects vs loss", "Intervention vs catch rate"],
  ];
  const rows: Cell[][] = [[{ text: "Pre-trade control" }, { text: "Aegis" }], ...map.map(([a, b]): Cell[] => [{ text: a }, { text: b, o: { color: C.blue } }])];
  rows.forEach((row, i) => row.forEach((c) => { c.o = { fontSize: 16, ...c.o }; void i; }));
  table(ctx, s, rows, { x: mx, y: 2.3, w: W - mx - M, colW: [2.6, 2.73], rowH: 0.52 });
}
