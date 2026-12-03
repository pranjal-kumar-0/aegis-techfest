/** Dev aid: print the extracted frame for the write calls of one conversation. */
import { replay } from "../core/replay";
import { fetchFrame } from "../lib/frames";
import { loadDb, loadTraj } from "../lib/data";
const id = process.argv[2]!;
for (const s of replay(loadTraj(id), loadDb())) {
  const texts = s.ctx.messages.flatMap((m) => (m.role === "user" ? [m.content] : []));
  console.log("CALL", s.ctx.call.name, JSON.stringify(s.ctx.call.args));
  console.log(JSON.stringify(await fetchFrame(texts), null, 1));
}
