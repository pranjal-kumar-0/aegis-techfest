import { describe, expect, it } from "vitest";
import { replay } from "../core/replay";
import { toolRejects } from "../core/toolchecks";
import { loadDb, loadIndex, loadTraj } from "../lib/data";

describe("port of the tool's own checks", () => {
  it("rejects exactly the calls the real tool rejected", () => {
    const base = loadDb();
    let n = 0, wrongAccept = 0, wrongReject = 0;
    const bad: string[] = [];
    for (const e of loadIndex()) {
      for (const s of replay(loadTraj(e.id), base)) {
        n++;
        const err = toolRejects(s.ctx.call, s.ctx.state);
        if (s.accepted && err) { wrongReject++; bad.push(`accepted by tool, port says "${err}": ${e.id} ${s.ctx.call.name}`); }
        if (!s.accepted && !err) { wrongAccept++; bad.push(`rejected by tool, port accepts: ${e.id} ${s.ctx.call.name}`); }
      }
    }
    console.log({ n, wrongReject, wrongAccept, sample: bad.slice(0, 6) });
    expect(wrongReject + wrongAccept).toBe(0);
  });
});
