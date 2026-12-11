/** Docs index and loader. Server only: reads ../docs at build time (override with AEGIS_DOCS_DIR). */
import fs from "node:fs";
import path from "node:path";

export type DocEntry = { slug: string; file: string; title: string };

/** Nav order. The empty slug is docs/README.md. */
export const DOCS: DocEntry[] = [
  { slug: "", file: "README.md", title: "Overview" },
  { slug: "quickstart", file: "quickstart.md", title: "Quickstart" },
  { slug: "concepts", file: "concepts.md", title: "Concepts" },
  { slug: "api", file: "api.md", title: "API reference" },
  { slug: "sdk", file: "sdk.md", title: "SDK" },
  { slug: "policy-studio", file: "policy-studio.md", title: "Policy studio" },
  { slug: "porting", file: "porting.md", title: "Porting to a new domain" },
  { slug: "deployment", file: "deployment.md", title: "Deployment" },
  { slug: "evaluation", file: "evaluation.md", title: "Evaluation and limits" },
];

const dir = () => process.env.AEGIS_DOCS_DIR ?? path.resolve(process.cwd(), "../docs");

export function readDoc(slug: string): { title: string; body: string } | null {
  const entry = DOCS.find((d) => d.slug === slug);
  if (!entry) return null;
  const body = fs.readFileSync(path.join(dir(), entry.file), "utf8");
  return { title: entry.title, body };
}
