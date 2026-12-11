/**
 * Small markdown parser for the docs. Fixed subset: h1 to h3, paragraphs, "-" and "1." lists,
 * fenced code with a language, inline code, bold, links, pipe tables and blockquotes.
 * No raw HTML. Relative links such as ./api.md#errors become /docs/api#errors.
 */

export type Inline = { t: "text"; v: string } | { t: "code"; v: string } | { t: "bold"; v: string } | { t: "link"; v: string; href: string };

export type Block =
  | { t: "heading"; level: 1 | 2 | 3; id: string; inline: Inline[] }
  | { t: "p"; inline: Inline[] }
  | { t: "list"; ordered: boolean; items: Inline[][] }
  | { t: "code"; lang: string; text: string }
  | { t: "table"; head: Inline[][]; rows: Inline[][][] }
  | { t: "quote"; inline: Inline[] };

export const slugify = (s: string): string =>
  s
    .toLowerCase()
    .replace(/`/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** ./api.md#errors to /docs/api#errors; README.md to /docs. */
export function docHref(href: string): string {
  const m = /^(?:\.\/)?([a-z0-9-]+)\.md(#.*)?$/i.exec(href);
  if (!m) return href;
  const slug = (m[1] ?? "").toLowerCase() === "readme" ? "" : (m[1] ?? "");
  return `/docs${slug ? `/${slug}` : ""}${m[2] ?? ""}`;
}

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let text = "";
  const flush = () => {
    if (text) out.push({ t: "text", v: text });
    text = "";
  };
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "`") {
      const end = src.indexOf("`", i + 1);
      if (end > i) {
        flush();
        out.push({ t: "code", v: src.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    } else if (ch === "*" && src[i + 1] === "*") {
      const end = src.indexOf("**", i + 2);
      if (end > i + 1) {
        flush();
        out.push({ t: "bold", v: src.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    } else if (ch === "[") {
      const m = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(src.slice(i));
      if (m) {
        flush();
        out.push({ t: "link", v: m[1] ?? "", href: docHref(m[2] ?? "") });
        i += m[0].length;
        continue;
      }
    }
    text += ch ?? "";
    i++;
  }
  flush();
  return out;
}

function splitRow(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let tick = false;
  const body = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  for (const ch of body) {
    if (ch === "`") tick = !tick;
    if (ch === "|" && !tick) {
      cells.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

const isSep = (line: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = /^```(\S*)\s*$/.exec(line);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i] ?? "")) body.push(lines[i++] ?? "");
      i++;
      blocks.push({ t: "code", lang: fence[1] ?? "", text: body.join("\n") });
      continue;
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      const text = (h[2] ?? "").trim();
      blocks.push({ t: "heading", level: (h[1] ?? "#").length as 1 | 2 | 3, id: slugify(text), inline: parseInline(text) });
      i++;
      continue;
    }
    if (line.trimStart().startsWith("|") && isSep(lines[i + 1] ?? "")) {
      const head = splitRow(line).map(parseInline);
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && (lines[i] ?? "").trimStart().startsWith("|")) rows.push(splitRow(lines[i++] ?? "").map(parseInline));
      blocks.push({ t: "table", head, rows });
      continue;
    }
    if (line.startsWith(">")) {
      const parts: string[] = [];
      while (i < lines.length && (lines[i] ?? "").startsWith(">")) parts.push((lines[i++] ?? "").replace(/^>\s?/, ""));
      blocks.push({ t: "quote", inline: parseInline(parts.join(" ")) });
      continue;
    }
    const li = /^(-|\d+\.)\s+(.*)$/.exec(line);
    if (li) {
      const ordered = li[1] !== "-";
      const items: Inline[][] = [];
      while (i < lines.length) {
        const m = /^(-|\d+\.)\s+(.*)$/.exec(lines[i] ?? "");
        if (!m || (m[1] !== "-") !== ordered) break;
        let text = m[2] ?? "";
        i++;
        while (i < lines.length && /^\s{2,}\S/.test(lines[i] ?? "")) text += ` ${(lines[i++] ?? "").trim()}`;
        items.push(parseInline(text));
      }
      blocks.push({ t: "list", ordered, items });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && (lines[i] ?? "").trim() && !/^(```|#{1,3}\s|>|-\s|\d+\.\s)/.test(lines[i] ?? "") && !(lines[i] ?? "").trimStart().startsWith("|")) para.push((lines[i++] ?? "").trim());
    if (!para.length) {
      para.push(line.trim());
      i++;
    }
    blocks.push({ t: "p", inline: parseInline(para.join(" ")) });
  }
  return blocks;
}
