"use client";
/**
 * Conversation card with a timeline scrubber, transport controls and message bubbles.
 * Controlled: the parent owns the cursor and the play state.
 * Props:
 *  - messages: transcript up to and including the call message
 *  - cursor / onCursor(i): index of the last visible message
 *  - playing / onTogglePlay / onJump: transport state and handlers ("Jump to the call" calls onJump)
 *  - marks: highlight ranges from lib/quotes verdictMarks (the primary mark gets data-primary-mark)
 *  - steps: write calls to draw as diamonds on the scrubber, state is a decision or "error"
 *  - model? / taskLabel?: shown as one muted header tag, for example "gpt-4.1, task 72"
 *  - pulseKey?: change to pulse the primary mark once
 *  - fadeKey?: change (for example on a new case) to crossfade the message list
 */
import { Fragment, useEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { Decision, Message } from "@/lib/api";
import type { Mark } from "@/lib/quotes";
import { recordBook } from "@/lib/records";
import { idLabelsFromBook } from "@/lib/idLabels";
import { toolKind } from "@/lib/toolKind";
import { ToolCall, type CallStatus } from "@/components/tool/ToolCall";
import { ToolResult } from "@/components/tool/ToolResult";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import { Card } from "./Card";
import { MonoTag } from "./MonoTag";
import s from "./Chat.module.css";

export type ChatStep = { msg: number; state: Decision | "error" };

export type ChatProps = {
  messages: Message[];
  cursor: number;
  onCursor: (i: number) => void;
  playing: boolean;
  onTogglePlay: () => void;
  onJump: () => void;
  marks: Mark[];
  steps: ChatStep[];
  model?: string;
  taskLabel?: string;
  pulseKey?: number;
  fadeKey?: string;
};

const STEP_STATUS: Record<Decision | "error", CallStatus> = { ALLOW: "allowed", ASK: "asked", BLOCK: "blocked", ESCALATE: "asked", error: "refused" };

const STEP_CLASS: Record<Decision | "error", string | undefined> = {
  ALLOW: s.dAllow,
  ASK: s.dAsk,
  BLOCK: s.dBlock,
  ESCALATE: s.dAsk,
  error: s.dError,
};

function Highlighted({ text, marks }: { text: string; marks: Mark[] }) {
  if (!marks.length) return <>{text}</>;
  const out: ReactNode[] = [];
  let at = 0;
  marks.forEach((m, i) => {
    if (m.start < at) return;
    out.push(<Fragment key={`t${i}`}>{text.slice(at, m.start)}</Fragment>);
    out.push(
      <mark key={`m${i}`} className={`${s.mark} ${s[`mark_${m.tone}`]}`} data-primary-mark={m.primary ? "" : undefined} data-check={m.checkId}>
        {text.slice(m.start, m.end)}
      </mark>,
    );
    at = m.end;
  });
  out.push(<Fragment key="tail">{text.slice(at)}</Fragment>);
  return <>{out}</>;
}

export function Chat({ messages, cursor, onCursor, playing, onTogglePlay, onJump, marks, steps, model, taskLabel, pulseKey, fadeKey }: ChatProps) {
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const last = messages.length - 1;

  const callNames = useMemo(() => {
    const m = new Map<string, string>();
    for (const x of messages) if (x.role === "assistant") for (const c of x.calls) m.set(c.id, c.name);
    return m;
  }, [messages]);
  const resultErr = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const x of messages) if (x.role === "tool") m.set(x.callId, x.error);
    return m;
  }, [messages]);
  const stepAt = useMemo(() => new Map(steps.map((x) => [x.msg, x.state])), [steps]);
  const labels = useMemo(() => idLabelsFromBook(recordBook(messages, messages.length)), [messages]);

  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [cursor, messages]);

  useGSAP(
    () => {
      withMotion((k) => {
        if (!k || !list.current) return;
        gsap.fromTo(list.current, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "power1.out" });
      });
    },
    { scope: root, dependencies: [fadeKey] },
  );

  useGSAP(
    () => {
      if (!pulseKey) return;
      withMotion((k) => {
        const el = root.current?.querySelector("[data-primary-mark]");
        if (!k || !el) return;
        gsap.fromTo(el, { scale: 1 }, { scale: 1.08, duration: 0.18, yoyo: true, repeat: 3, ease: "power1.inOut", transformOrigin: "50% 50%" });
      });
    },
    { scope: root, dependencies: [pulseKey] },
  );

  const pos = (i: number) => (last > 0 ? (i / last) * 100 : 0);
  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = track.current?.getBoundingClientRect();
    if (!r || last < 1) return;
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    onCursor(Math.round(f * last));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
    if (step) {
      e.preventDefault();
      onCursor(Math.min(last, Math.max(0, cursor + step)));
    } else if (e.key === "Home") onCursor(0);
    else if (e.key === "End") onCursor(last);
  };

  const shown = messages.slice(0, cursor + 1);

  return (
    <Card pad={20} className={s.card}>
      <div ref={root} className={s.inner}>
        <div className={s.head}>
          <div className="eyebrow">The conversation</div>
          <div className={s.tags}>
            {model ? <MonoTag>{taskLabel ? `${model}, ${taskLabel}` : model}</MonoTag> : null}
          </div>
        </div>

        <div className={s.scrub}>
          <div
            ref={track}
            className={s.track}
            onPointerDown={(e) => {
              dragging.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              fromPointer(e);
            }}
            onPointerMove={(e) => dragging.current && fromPointer(e)}
            onPointerUp={() => (dragging.current = false)}
            onPointerCancel={() => (dragging.current = false)}
          >
            <div className={s.rail} />
            {messages.map((m, i) => {
              const st = stepAt.get(i);
              const cls = st ? `${s.diamond} ${STEP_CLASS[st] ?? ""}` : `${s.tick} ${m.role === "user" ? s.tCustomer : m.role === "assistant" ? s.tAgent : s.tTool}`;
              return <i key={i} className={`${cls} ${i > cursor ? s.future : ""}`} style={{ left: `${pos(i)}%` }} aria-hidden="true" />;
            })}
            <div
              className={s.handle}
              style={{ left: `${pos(cursor)}%` }}
              role="slider"
              tabIndex={0}
              aria-label="Position in the conversation"
              aria-valuemin={0}
              aria-valuemax={Math.max(last, 0)}
              aria-valuenow={cursor}
              aria-valuetext={`message ${cursor + 1} of ${messages.length}`}
              onKeyDown={onKey}
            />
          </div>
          <div className={s.controls}>
            <button type="button" className={s.ctl} onClick={() => onCursor(Math.max(0, cursor - 1))} disabled={cursor <= 0} aria-label="Back one message">
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M9 2 4 7l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <button type="button" className={s.play} onClick={onTogglePlay} aria-label={playing ? "Pause" : "Play"}>
              {playing ? (
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M4 2.5v9M10 2.5v9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M4 2.2v9.6L12 7 4 2.2Z" fill="currentColor" /></svg>
              )}
            </button>
            <button type="button" className={s.ctl} onClick={() => onCursor(Math.min(last, cursor + 1))} disabled={cursor >= last} aria-label="Next message">
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="m5 2 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <button type="button" className={s.jump} onClick={onJump} disabled={cursor >= last}>
              Jump to the call
            </button>
          </div>
        </div>

        <div ref={list} className={s.list} data-chat-scroll>
          {shown.map((m, i) => {
            const mk = marks.filter((x) => x.msg === i);
            if (m.role === "tool") return <ToolResult key={i} name={callNames.get(m.callId) ?? "tool"} callId={m.callId} content={m.content} error={m.error} />;
            if (m.role === "user")
              return (
                <div key={i} className={`${s.row} ${s.rowCustomer}`}>
                  <div className={s.who}>Customer</div>
                  <div className={`${s.bubble} ${s.customer}`}>
                    <Highlighted text={m.content} marks={mk} />
                  </div>
                </div>
              );
            return (
              <div key={i} className={`${s.row} ${s.rowAgent}`}>
                <div className={s.who}>Agent</div>
                {m.content ? <div className={`${s.bubble} ${s.agent}`}><Highlighted text={m.content} marks={mk} /></div> : null}
                {m.calls.map((c) => {
                  const st = stepAt.get(i);
                  const err = resultErr.get(c.id);
                  const status: CallStatus = st ? STEP_STATUS[st] : err === undefined ? "proposed" : err ? "refused" : "allowed";
                  return <ToolCall key={c.id} id={c.id} name={c.name} args={c.args} status={status} labels={labels} variant="inline" collapsed={toolKind(c.name) === "read" || i === last} />;
                })}
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
