/**
 * GSAP timelines for the Pipeline. buildRun plays a verdict (about 2.4 s), buildExplain reveals
 * the four lanes and sends the token across. Both expect to run inside useGSAP with k from
 * withMotion (durations are multiplied by k, so k = 0 is not used: callers skip the build).
 */
import type { Decision, Tier, Verdict } from "@/lib/api";
import { gsap } from "@/lib/gsap";

type Geo = { stops: number[]; agent: number; db: number; laneW: number };

const TONE_VAR: Record<Decision, string> = { ALLOW: "#0f8a5f", ASK: "#c27100", BLOCK: "#d6382b", ESCALATE: "#c27100" };

function geometry(root: HTMLElement): Geo | null {
  const rail = root.querySelector<HTMLElement>("[data-rail]");
  const agent = root.querySelector<HTMLElement>("[data-node='agent']");
  const db = root.querySelector<HTMLElement>("[data-node='db']");
  const lane = root.querySelector<HTMLElement>("[data-lane]");
  const stops = [...root.querySelectorAll<HTMLElement>("[data-stop]")];
  if (!rail || !agent || !db || !lane || stops.length < 4) return null;
  const railRect = rail.getBoundingClientRect();
  // Slides scale the stage with a CSS transform, so measured rects are scaled; undo that to get layout pixels.
  const scale = rail.offsetWidth > 0 ? railRect.width / rail.offsetWidth : 1;
  const c = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return (r.left + r.width / 2 - railRect.left) / scale;
  };
  return { stops: stops.map(c), agent: c(agent), db: c(db), laneW: lane.getBoundingClientRect().width / scale };
}

type Token = { el: HTMLElement; text: HTMLElement | null };

function moveTo(tl: gsap.core.Timeline, t: Token, g: Geo, at: "agent" | "db" | Tier, dur: number, pos?: string | number) {
  const small = at === "agent" || at === "db";
  const cx = at === "agent" ? g.agent : at === "db" ? g.db : (g.stops[at] ?? 0);
  const w = small ? 28 : g.laneW;
  tl.to(t.el, { x: cx - w / 2, width: w, duration: dur, ease: "power2.inOut" }, pos);
  if (t.text) tl.to(t.text, { opacity: small ? 0 : 1, duration: dur, ease: "power1.inOut" }, "<");
}

function initToken(t: Token, g: Geo) {
  gsap.set(t.el, { x: g.agent - 14, width: 28, opacity: 1 });
  if (t.text) gsap.set(t.text, { opacity: 0 });
}

export function buildExplain(root: HTMLElement): void {
  const g = geometry(root);
  const token = root.querySelector<HTMLElement>("[data-token]");
  const lanes = root.querySelectorAll("[data-lane]");
  if (!g || !token) return;
  const t: Token = { el: token, text: token.querySelector<HTMLElement>("[data-token-text]") };
  gsap.set(lanes, { opacity: 0, y: 10 });
  initToken(t, g);
  const tl = gsap.timeline();
  tl.to(lanes, { opacity: 1, y: 0, duration: 0.4, stagger: 0.14, ease: "power2.out" }, 0);
  moveTo(tl, t, g, 0, 0.35, 0.1);
  for (const i of [1, 2, 3] as const) moveTo(tl, t, g, i, 0.3, `>+0.12`);
  moveTo(tl, t, g, "db", 0.35, ">+0.12");
  tl.to(t.el, { opacity: 0, duration: 0.2 });
}

export function buildRun(root: HTMLElement, verdict: Verdict): void {
  const g = geometry(root);
  const token = root.querySelector<HTMLElement>("[data-token]");
  if (!g || !token) return;
  const t: Token = { el: token, text: token.querySelector<HTMLElement>("[data-token-text]") };
  const lane = (i: number) => root.querySelector<HTMLElement>(`[data-lane='${i}']`);
  const rows = (i: number) => [...root.querySelectorAll<HTMLElement>(`[data-lane='${i}'] [data-row]`)];
  const glyphs = (i: number) => [...root.querySelectorAll<HTMLElement>(`[data-lane='${i}'] [data-glyph]`)];
  const ring = (i: number) => lane(i)?.querySelector<HTMLElement>("[data-ring]") ?? null;
  const dbFill = root.querySelector<HTMLElement>("[data-db-fill]");
  const agentRing = root.querySelector<HTMLElement>("[data-agent-ring]");
  const allow = verdict.decision === "ALLOW";
  const last = Math.min(verdict.decidedAt, 2) as Tier;
  const tierHasChecks = (i: number) => verdict.checks.some((c) => c.tier === i && c.status !== "skip");

  for (let i = 0; i < 4; i++) {
    gsap.set(rows(i), { opacity: 0, y: 4 });
    gsap.set(glyphs(i), { scale: 0.6 });
    const r = ring(i);
    if (r) gsap.set(r, { opacity: 0, borderColor: TONE_VAR[verdict.decision] });
  }
  const skipped = [0, 1, 2].filter((i) => i > last || !tierHasChecks(i));
  gsap.set(skipped.map(lane).filter(Boolean), { opacity: 1 });
  const dbIcon = root.querySelector<SVGElement>("[data-node='db'] svg");
  if (dbFill) gsap.set(dbFill, { opacity: 0 });
  if (dbIcon && allow) gsap.set(dbIcon, { color: "#0b0d12" });
  if (agentRing) gsap.set(agentRing, { opacity: 0 });
  initToken(t, g);

  const tl = gsap.timeline();
  moveTo(tl, t, g, 0, 0.35);
  for (let n = 0; n <= last; n++) {
    const tier = n as Tier;
    const rs = rows(tier);
    const failing = tier === verdict.decidedAt && !allow;
    tl.to(rs, { opacity: 1, y: 0, duration: 0.25, stagger: { amount: Math.min(0.5, rs.length * 0.06) }, ease: "power2.out" }, ">");
    tl.to(glyphs(tier), { scale: 1, duration: 0.25, stagger: { amount: Math.min(0.5, rs.length * 0.06) }, ease: "back.out(2)" }, "<");
    const r = ring(tier);
    if (failing) {
      if (r) tl.to(r, { opacity: 1, duration: 0.2 }, ">");
      tl.to(t.el, { x: `+=2`, duration: 0.05, yoyo: true, repeat: 3, ease: "none" }, ">");
      moveTo(tl, t, g, "agent", 0.5, ">+0.05");
      if (agentRing) tl.to(agentRing, { opacity: 1, duration: 0.2 }, ">-0.1");
      const rest = [0, 1, 2].filter((x) => x > tier).map(lane).filter(Boolean);
      if (rest.length) tl.to(rest, { opacity: 0.45, duration: 0.3 }, "<");
      tl.to(t.el, { opacity: 0, duration: 0.15 }, ">");
      return;
    }
    if (r) {
      tl.to(r, { opacity: 1, borderColor: TONE_VAR.ALLOW, duration: 0.1 }, ">");
      tl.to(r, { opacity: 0, duration: 0.2 }, ">");
    }
    if (tier < last) moveTo(tl, t, g, (tier + 1) as Tier, 0.25, ">");
  }
  const dim = skipped.map(lane).filter(Boolean);
  if (dim.length) tl.to(dim, { opacity: 0.45, duration: 0.3 }, ">");
  moveTo(tl, t, g, "db", 0.4, ">");
  if (dbFill) tl.to(dbFill, { opacity: 1, duration: 0.25 }, ">-0.1");
  if (dbIcon) tl.to(dbIcon, { color: "#ffffff", duration: 0.25 }, "<");
  tl.to(t.el, { opacity: 0, duration: 0.15 }, ">");
}
