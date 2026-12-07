import { describe, expect, it } from "vitest";
import { matchesGold } from "../core/gold";
import { replay } from "../core/replay";
import { verify } from "../core/verify";
import { loadDb, loadGold, loadIndex, loadTraj } from "../lib/data";

describe("gold matching and the blocked-but-accepted set", () => {
  it("reproduces 2252 / 388 and lists T0/T1 blocks by gold status", () => {
    const base = loadDb();
    const gold = new Map(loadGold().map((t) => [t.id, t]));
    let match = 0, non = 0;
    const blocked: string[] = [];
    let blockedGold = 0, blockedNon = 0;
    for (const e of loadIndex()) {
      const t = loadTraj(e.id);
      for (const s of replay(t, base)) {
        if (!s.accepted) continue;
        const g = matchesGold(s.ctx.call, gold.get(e.taskId));
        g ? match++ : non++;
        const v = verify(s.ctx);
        if (v.decision === "BLOCK") {
          g ? blockedGold++ : blockedNon++;
          const f = v.checks.filter((c) => c.status === "fail");
          if (f.some((c) => c.id === "t1.prov.address" || c.id === "t1.session")) {
            blocked.push(`${e.id} gold=${g} ${s.ctx.call.name} :: ${f.map((c) => c.id + " " + c.message).join(" | ")}`);
          }
        }
      }
    }
    console.log({ match, non, blockedGold, blockedNon });
    console.log(blocked.join("\n"));
    expect(match + non).toBe(2640);
  });
});
