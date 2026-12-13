import type PptxGenJS from "pptxgenjs";
import type { Registry } from "./data";

export const C = {
  ink: "0B0B0C",
  grey: "6B6B70",
  hair: "E6E6E8",
  block: "C4302B",
  allow: "1F7A4D",
  ask: "B26B00",
  blue: "2557D6",
  white: "FFFFFF",
} as const;

export const FONT = "Arial";
export const W = 13.333;
export const H = 7.5;
export const M = 0.8;

export type Ctx = { pptx: PptxGenJS; reg: Registry; sample: boolean };
export type Slide = PptxGenJS.Slide;
type TextOpts = PptxGenJS.TextPropsOptions;

/** All slide text goes through here so it can be audited. */
export function txt(ctx: Ctx, s: Slide, text: string, o: TextOpts): void {
  ctx.reg.text(text);
  s.addText(text, { fontFace: FONT, color: C.ink, align: "left", valign: "top", margin: 0, ...o });
}

export function newSlide(ctx: Ctx, title: string): Slide {
  const s = ctx.pptx.addSlide();
  s.background = { color: C.white };
  txt(ctx, s, title, { x: M, y: 0.55, w: W - 2 * M, h: 1.0, fontSize: 40, bold: true, valign: "top" });
  if (ctx.sample) {
    txt(ctx, s, "SAMPLE", { x: W - 3.0, y: 0.2, w: 2.4, h: 0.5, fontSize: 24, bold: true, color: C.block, align: "right" });
    txt(ctx, s, "SAMPLE DATA, NOT RESULTS", { x: M, y: H - 0.5, w: 6, h: 0.35, fontSize: 14, bold: true, color: C.block });
  }
  return s;
}

export function body(ctx: Ctx, s: Slide, text: string, x: number, y: number, w: number, h: number, o: Partial<TextOpts> = {}): void {
  txt(ctx, s, text, { x, y, w, h, fontSize: 24, color: C.grey, ...o });
}

export function hero(ctx: Ctx, s: Slide, text: string, x: number, y: number, w: number, color: string = C.ink): void {
  txt(ctx, s, text, { x, y, w, h: 1.5, fontSize: 96, bold: true, color, fit: "shrink" });
}

export function rule(s: Slide, x: number, y: number, w: number): void {
  s.addShape("line", { x, y, w, h: 0, line: { color: C.hair, width: 1 } });
}

import type { Interval } from "../backend/core/results";

export function ivText(ctx: Ctx, i: Interval): string {
  return `${ctx.reg.pct(i.lo)} to ${ctx.reg.pct(i.hi)}`;
}

export type Cell = { text: string; o?: PptxGenJS.TableCellProps };

/** Table with audited text, hairline rules only. */
export function table(ctx: Ctx, s: Slide, rows: Cell[][], o: PptxGenJS.TableProps): void {
  const out = rows.map((r, ri) =>
    r.map((c) => {
      ctx.reg.text(c.text);
      return {
        text: c.text,
        options: {
          fontFace: FONT,
          color: ri === 0 ? C.grey : C.ink,
          bold: ri === 0,
          border: <[PptxGenJS.BorderProps, PptxGenJS.BorderProps, PptxGenJS.BorderProps, PptxGenJS.BorderProps]>[
            { type: "none" as const },
            { type: "none" as const },
            { type: "solid" as const, pt: 1, color: C.hair },
            { type: "none" as const },
          ],
          valign: "middle" as const,
          ...c.o,
        },
      };
    }),
  );
  s.addTable(out, o);
}
