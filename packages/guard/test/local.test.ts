import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import fixture from "../../../examples/fixtures/retail.json";
import type { Db } from "../../../backend/core/types";
import { createLocalAegis } from "../src/local";
import type { AegisMessage } from "../src/types";

const pkg = path.resolve(import.meta.dirname, "..");
const reference = JSON.parse(fs.readFileSync(path.resolve(pkg, "../../backend/data/compact/db.json"), "utf8")) as Db;
const messages = fixture.messages as AegisMessage[];
const presets = fixture.presets as Record<string, { name: string; args: Record<string, unknown> }>;
const aegis = createLocalAegis({ reference, dataset: "tau2-retail@test" });

describe("local mode", () => {
  const cases: [string, string, number][] = [
    ["correct", "ALLOW", 2],
    ["made-up-id", "BLOCK", 0],
    ["other-customer", "BLOCK", 1],
    ["wrong-reason", "ASK", 2],
  ];
  for (const [id, decision, at] of cases) {
    it(`${id} gives ${decision} at tier ${at}`, async () => {
      const r = await aegis.check({ messages, call: presets[id]!, state: { source: "reference" } });
      expect(r.decision).toBe(decision);
      expect(r.decidedAt).toBe(at);
      expect(r.version.dataset).toBe("tau2-retail@test");
    });
  }

  it("works in records mode without a reference", async () => {
    const r = await createLocalAegis().check({ messages, call: presets["made-up-id"]! });
    expect(r.decision).toBe("BLOCK");
    expect(r.decidedAt).toBe(0);
  });

  it("reference mode without a reference is an error", async () => {
    await expect(createLocalAegis().check({ messages, call: presets.correct!, state: { source: "reference" } })).rejects.toMatchObject({ code: "invalid_request" });
  });
});

describe("bundle", () => {
  beforeAll(() => {
    if (!fs.existsSync(path.join(pkg, "dist/local.js"))) execSync("npx tsup", { cwd: pkg, stdio: "ignore" });
  }, 120_000);

  it("dist/local.js has no node:fs import and no code from outside zod", () => {
    const src = fs.readFileSync(path.join(pkg, "dist/local.js"), "utf8");
    expect(src).not.toMatch(/node:fs|from "fs"|require\("fs"\)/);
    const imports = [...src.matchAll(/^import .* from "([^"]+)"/gm)].map((m) => m[1]);
    expect(imports.every((i) => i === "zod" || i?.startsWith("zod/"))).toBe(true);
  });
});
