/** Split a policy document into clauses: one per bullet, one per sentence of a paragraph. Code only. */
import { createHash } from "node:crypto";

export type Clause = {
  /** stable: section slug plus a hash of the text, so reordering or editing other lines keeps it */
  id: string;
  section: string;
  kind: "bullet" | "sentence";
  text: string;
  /** 1-based line of the clause in the source */
  line: number;
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "policy";
const plain = (s: string) => s.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
const SENTENCE_END = /(?<=[.!?]['"]?)\s+(?=[A-Z](?![A-Z]))/;

export function splitPolicy(md: string): Clause[] {
  const out: Clause[] = [];
  const seen = new Set<string>();
  let section = "Policy";
  let para: { text: string; line: number }[] = [];

  const add = (kind: Clause["kind"], raw: string, line: number) => {
    const text = plain(raw);
    if (!text) return;
    const base = `${slug(section)}-${createHash("sha1").update(text).digest("hex").slice(0, 6)}`;
    let id = base;
    for (let n = 2; seen.has(id); n++) id = `${base}-${n}`;
    seen.add(id);
    out.push({ id, section, kind, text, line });
  };
  const flush = () => {
    if (!para.length) return;
    const text = para.map((p) => p.text).join(" ");
    for (const s of plain(text).split(SENTENCE_END)) add("sentence", s, para[0]!.line);
    para = [];
  };

  md.split("\n").forEach((raw, i) => {
    const line = raw.trim();
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    const bullet = /^[-*]\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      section = plain(heading[1]!);
    } else if (bullet) {
      flush();
      add("bullet", bullet[1]!, i + 1);
    } else if (!line) {
      flush();
    } else {
      para.push({ text: line, line: i + 1 });
    }
  });
  flush();
  return out;
}

export const policyHash = (md: string) => createHash("sha256").update(md).digest("hex").slice(0, 16);
