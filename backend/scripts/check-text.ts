import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const targets = [
  "frontend/app", "frontend/components", "frontend/lib",
  "ppt", "ppt/slides",
  "backend/core", "backend/server", "backend/scripts", "backend/data/results",
  "frontend/hooks", "docs", "packages", "examples", ".github",
  "BUILD_SPEC.md", "README.md", "PROD_PLAN.md", "docker-compose.yml",
];
const EXT = /\.(ts|tsx|js|jsx|mjs|json|md|css|html|py|sh|yml|yaml)$/;
const BAD: Record<string, string> = { "\u2014": "U+2014 EM DASH", "\u2013": "U+2013 EN DASH" };

const files = new Set<string>();
function add(p: string, recurse: boolean): void {
  if (!existsSync(p)) return;
  const st = statSync(p);
  if (st.isFile()) { if (EXT.test(p)) files.add(p); return; }
  for (const e of readdirSync(p)) {
    if (e === "node_modules" || e === ".next" || e === "dist") continue;
    const q = join(p, e);
    const qs = statSync(q);
    if (qs.isFile()) { if (EXT.test(q)) files.add(q); }
    else if (recurse) add(q, true);
  }
}
for (const t of targets) {
  // ppt is shallow (ppt/*.ts); ppt/slides is listed separately.
  add(join(root, t), t !== "ppt");
}

const hits: string[] = [];
for (const f of files) {
  readFileSync(f, "utf8").split("\n").forEach((line, i) => {
    for (const ch of line) {
      const name = BAD[ch];
      if (name) hits.push(`${f.slice(root.length + 1)}:${i + 1} ${name}`);
    }
  });
}
if (hits.length) {
  console.error(`Found ${hits.length} dash character(s):\n${hits.join("\n")}`);
  process.exit(1);
}
console.log(`check-text: ${files.size} files clean`);
