import PptxGenJS from "pptxgenjs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Registry, loadPolicySummary, loadRealFailures, loadRealFailuresClean, loadResults } from "./data";
import type { Ctx } from "./theme";
import { slide01 } from "./slides/s01-title";
import { slide02 } from "./slides/s02-call";
import { slide03 } from "./slides/s03-thesis";
import { slide04 } from "./slides/s04-provenance";
import { slide05 } from "./slides/s05-architecture";
import { slide06 } from "./slides/s06-t2";
import { slide09 } from "./slides/s09-misses";
import { slide08 } from "./slides/s08-real";
import { slide12 } from "./slides/s12-policy";
import { slide11 } from "./slides/s11-related";
import { slide07 } from "./slides/s07-speed";
import { slide10 } from "./slides/s10-synthetic";

async function main(): Promise<void> {
  const sample = process.argv.includes("--sample");
  const results = loadResults(sample);
  const real = loadRealFailures();
  const clean = loadRealFailuresClean();
  const policy = loadPolicySummary();
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = "Aegis finals";
  pptx.author = "teamMeowMan";
  const ctx: Ctx = { pptx, reg: new Registry(results, real, clean, policy), sample };

  slide01(ctx);
  slide02(ctx);
  slide03(ctx, real);
  slide04(ctx);
  slide05(ctx, results);
  slide06(ctx);
  slide07(ctx, results);
  slide08(ctx, real, clean);
  slide09(ctx);
  slide10(ctx, results);
  slide12(ctx, policy);
  slide11(ctx, real);

  ctx.reg.verify();
  const out = resolve(dirname(fileURLToPath(import.meta.url)), sample ? "aegis-sample.pptx" : "aegis-finals.pptx");
  await pptx.writeFile({ fileName: out });
  console.log(`wrote ${out}`);
}

main().catch((e) => {
  console.error(String(e instanceof Error ? e.message : e));
  process.exit(1);
});
