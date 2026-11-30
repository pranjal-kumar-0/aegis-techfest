"use client";
/**
 * The four-tier pipeline, the centerpiece of the product screen and of two slides.
 * Props:
 *  - verdict: Verdict | null. A verdict plays the run (token from Agent through the lanes to
 *    Database or back to Agent). null is the explainer mode: the four plain questions and their
 *    sub captions, no checks and no verdict.
 *  - playKey?: number. The animation runs on mount and again whenever this or the verdict changes.
 *  - tool?: raw tool name drawn as a ToolChip on the moving token (any other text is written as is, default "The call").
 *  - counts?: per-tier caption under each lane, for example { 1: "83 blocked" }. Shown in
 *    explainer mode and under finished lanes.
 *  - messages? / callMsg?: transcript and index of the call, used to show customer quotes in check
 *    messages as whole words.
 *  - size?: "default" | "slide" (compact lanes with larger type for the 1920 stage).
 * A finished lane lists only failing or asking checks; passed checks sit behind an "n passed" toggle.
 */
import { useRef, type ReactNode } from "react";
import type { Check, Message, Tier, Verdict } from "@/lib/api";
import { displayMessage } from "@/lib/quotes";
import { useGSAP, withMotion } from "@/lib/gsap";
import { ToolChip } from "@/components/tool/ToolChip";
import { PipelineLane, type LaneState, type LaneTone } from "./PipelineLane";
import { buildExplain, buildRun } from "./pipelineMotion";
import s from "./Pipeline.module.css";

export type PipelineProps = {
  verdict: Verdict | null;
  playKey?: number;
  tool?: string;
  counts?: Partial<Record<Tier, ReactNode>>;
  messages?: Message[];
  callMsg?: number;
  size?: "default" | "slide";
};

const TIERS: Tier[] = [0, 1, 2, 3];

function laneTone(checks: Check[]): LaneTone {
  if (checks.some((c) => c.status === "fail")) return "block";
  if (checks.some((c) => c.status === "ask")) return "ask";
  return "none";
}

function NodeIcon({ kind }: { kind: "agent" | "db" }) {
  return kind === "agent" ? (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <rect x="3" y="5" width="12" height="9" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M9 5V2.5M6.5 9.5h.01M11.5 9.5h.01" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <ellipse cx="9" cy="4.5" rx="5.5" ry="2.3" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3.5 4.5v9c0 1.3 2.5 2.3 5.5 2.3s5.5-1 5.5-2.3v-9M3.5 9c0 1.3 2.5 2.3 5.5 2.3s5.5-1 5.5-2.3" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export function Pipeline({ verdict, playKey = 0, tool, counts, messages, callMsg, size = "default" }: PipelineProps) {
  const root = useRef<HTMLDivElement>(null);
  const message = (c: Check) => (messages && callMsg !== undefined ? displayMessage(messages, callMsg, c) : c.message);

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      withMotion((k) => {
        if (!k) return;
        if (verdict) buildRun(el, verdict);
        else buildExplain(el);
      });
    },
    { scope: root, dependencies: [playKey, verdict] },
  );

  const checksOf = (t: Tier) => (verdict ? verdict.checks.filter((c) => c.tier === t && c.status !== "skip") : []);
  const stateOf = (t: Tier): LaneState => {
    if (t === 3) return "unbuilt";
    if (!verdict) return "explain";
    return checksOf(t).length === 0 && t > verdict.decidedAt ? "skip" : "run";
  };
  const decision = verdict?.decision;
  const cls = [s.pipe, size === "slide" ? s.slide : ""].filter(Boolean).join(" ");

  return (
    <div ref={root} className={cls}>
      <div className={`${s.node} ${s.nodeAgent}`}>
        <span className={s.circle} data-node="agent">
          <i className={`${s.agentRing} ${decision === "ASK" || decision === "BLOCK" ? s[`ring_${decision.toLowerCase()}`] : ""}`} data-agent-ring />
          <NodeIcon kind="agent" />
        </span>
        <span className={s.nodeLabel}>Agent</span>
      </div>
      <div className={s.rail} data-rail>
        <i className={s.line} aria-hidden="true" />
        {TIERS.map((t) => (
          <i key={t} className={s.stop} data-stop style={{ left: `calc((100% - 36px) / 4 * ${t + 0.5} + ${t * 12}px)` }} aria-hidden="true" />
        ))}
        <div className={s.token} data-token>
          <span data-token-text className={s.tokenText}>
            {tool && /^[a-z0-9_]+$/.test(tool) ? <ToolChip name={tool} size="sm" /> : (tool ?? "The call")}
          </span>
        </div>
      </div>
      <div className={`${s.node} ${s.nodeDb}`}>
        <span className={s.circle} data-node="db">
          <i className={`${s.dbFill} ${decision === "ALLOW" ? s.dbOn : ""}`} data-db-fill />
          <NodeIcon kind="db" />
        </span>
        <span className={s.nodeLabel}>Database</span>
      </div>

      <div className={s.lanes}>
        {TIERS.map((t) => {
          const checks = checksOf(t);
          const st = stateOf(t);
          return <PipelineLane key={t} tier={t} state={st} checks={checks} tone={st === "run" ? laneTone(checks) : "none"} count={counts?.[t]} message={message} size={size} />;
        })}
      </div>

    </div>
  );
}
