import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    local: "src/local.ts",
    openai: "src/adapters/openai.ts",
    anthropic: "src/adapters/anthropic.ts",
    langchain: "src/adapters/langchain.ts",
  },
  format: ["esm"],
  target: "es2022",
  platform: "neutral",
  dts: true,
  clean: true,
  // The pure core is imported by relative path from backend/core and is bundled into dist/local.js.
  // Only zod stays external.
  external: ["zod"],
  noExternal: [/^\.{1,2}\//],
});
