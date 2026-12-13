import type { RealFailuresFile } from "../../backend/core/realFailures";
import { C, M, W, type Ctx, newSlide, txt, body } from "../theme";

export function slide11(ctx: Ctx, real: RealFailuresFile): void {
  const s = newSlide(ctx, "Not all of this is new");
  const cw = (W - 2 * M - 0.8) / 2;
  const cols: [string, string, string[], number][] = [
    ["Done before", C.grey, [
      `ScopeBlind replayed the same ${ctx.reg.n(real.meta.runs)} runs through a pre-execution Cedar gate and found the address change gap (github.com/ScopeBlind/benchmark-replays)`,
      "Policy to rules compilers: NOMOS (arXiv 2610.11030), IBM ToolGuard (arXiv 2507.16459), AWS AgentCore Policy with Cedar",
      "PolicyGuard returns fixes to the agent (arXiv 2606.29225)",
      "CaMeL does proper taint tracking (arXiv 2503.18813)",
      "Our T0 and T1 checks, replay and address gap reproduce and extend this work",
    ], M],
    ["What we add", C.blue, [
      "The intent check: a model only reads the customer's words into quotes, code drops any quote not in the chat, code decides",
      "The measurement on real failures",
      "Two more tool gaps we did not find reported: ownership not checked, identity exchanges accepted",
      "An open TypeScript implementation with an API and SDK",
    ], M + cw + 0.8],
  ];
  for (const [head, color, items, x] of cols) {
    txt(ctx, s, head, { x, y: 1.6, w: cw, h: 0.5, fontSize: 24, bold: true, color });
    items.forEach((l, i) => body(ctx, s, l, x, 2.2 + i * 0.95, cw, 0.9, { fontSize: 16, color: C.ink }));
  }
}
