import { defineConfig } from "tsup";

export default defineConfig({
  entry: { server: "server/index.ts" },
  format: ["esm"],
  target: "node20",
  outDir: "dist",
  platform: "node",
  clean: true,
  sourcemap: false,
  // bundle all local code, keep runtime dependencies external
  external: ["hono", "@hono/node-server", "zod"],
  noExternal: [/^\.{0,2}\//],
});
