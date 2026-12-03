import { replay } from "../core/replay";
import { loadDb, loadIndex, loadTraj } from "../lib/data";
const base = loadDb();
const keys = new Set<string>();
let calls = 0, chars = 0;
for (const e of loadIndex()) {
  for (const s of replay(loadTraj(e.id), base)) {
    calls++;
    const k = s.ctx.messages.filter((m) => m.role === "user").map((m: any) => m.content).join("\n");
    if (!keys.has(k)) { keys.add(k); chars += k.length; }
  }
}
console.log({ calls, uniquePrefixes: keys.size, avgChars: Math.round(chars / keys.size) });
