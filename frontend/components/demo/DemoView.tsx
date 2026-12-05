"use client";
/**
 * The product screen below the hero: case strip, conversation, call, Break it,
 * pipeline, compare (only when the call is not allowed) and verdict cards. No props. State lives here:
 *  - case and Break it preset (mirrored to `?case=E&edit=2`)
 *  - cursor and play state of the conversation (usePlayback)
 *  - `shown`: the verdict that is on screen plus a counter that replays every animation
 * Data: GET /api/sims/:id (useSim), POST /api/verify (useCaseVerdict).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Decision, Verdict } from "@/lib/api";
import { CASES, caseByKey, type CaseKey, type Preset } from "@/lib/cases";
import { changedArgKeys } from "@/lib/callView";
import { flaggedKeys } from "@/lib/flagged";
import { idLabelsFromBook, sessionUserOf } from "@/lib/idLabels";
import { recordBook } from "@/lib/records";
import { verdictMarks } from "@/lib/quotes";
import { useSim } from "@/hooks/useSim";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import { Chat, type ChatStep } from "@/components/ui/Chat";
import { ToolCall, type CallStatus } from "@/components/tool/ToolCall";
import { Pipeline } from "@/components/ui/Pipeline";
import { CompareCard } from "@/components/ui/CompareCard";
import { VerdictCard } from "@/components/ui/VerdictCard";
import { Card, Eyebrow } from "@/components/ui";
import { BreakIt } from "./BreakIt";
import { CaseStrip } from "./CaseStrip";
import { Connector } from "./Connector";
import { useCaseVerdict } from "./useCaseVerdict";
import { usePlayback } from "./usePlayback";
import { readUrl, useUrlWriter } from "./useUrlState";
import s from "./demo.module.css";

const POST_PIPELINE = 2.3;

type Shown = { verdict: Verdict; key: number };

export function DemoView() {
  const root = useRef<HTMLDivElement>(null);
  const [caseKey, setCaseKey] = useState<CaseKey>("A");
  const [presetId, setPresetId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [ran, setRan] = useState<Record<string, Decision>>({});
  const [shown, setShown] = useState<Shown | null>(null);
  const [pulseKey, setPulseKey] = useState(0);
  const pending = useRef<"play" | "jump">("play");

  const c = caseByKey(caseKey);
  const preset: Preset | null = c.breakIt.find((p) => p.id === presetId) ?? null;
  const simState = useSim(ready ? c.simId : null);
  const sim = simState.data?.id === c.simId ? simState.data : null;
  const playback = usePlayback(sim ? sim.messages.slice(0, c.msg + 1) : null);
  const { cursor, last } = playback;
  const cv = useCaseVerdict(sim, c, preset);

  // initial state from the address bar; a bare URL auto-plays case A once
  useEffect(() => {
    const u = readUrl();
    const key = u.case ?? "A";
    const p = u.edit ? caseByKey(key).breakIt[u.edit - 1] : undefined;
    pending.current = u.case ? "jump" : "play";
    setCaseKey(key);
    setPresetId(p?.id ?? null);
    setReady(true);
  }, []);
  useUrlWriter(ready, caseKey, preset ? c.breakIt.indexOf(preset) + 1 : null);

  const messages = useMemo(() => (sim ? sim.messages.slice(0, c.msg + 1) : []), [sim, c.msg]);

  // a new case (or its conversation arriving) starts playback
  const simReady = Boolean(sim);
  useEffect(() => {
    if (!simReady) return;
    playback.start(pending.current);
    pending.current = "play";
    // start only depends on the message count, which is fixed per case
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseKey, simReady]);

  const arrived = simReady && cursor >= last && last >= 0;

  useEffect(() => {
    if (!arrived) setShown(null);
    else if (cv.verdict) setShown((prev) => ({ verdict: cv.verdict as Verdict, key: (prev?.key ?? 0) + 1 }));
  }, [arrived, cv.verdict]);

  useEffect(() => {
    if (preset && cv.verdict) setRan((r) => (r[preset.id] === cv.verdict?.decision ? r : { ...r, [preset.id]: (cv.verdict as Verdict).decision }));
  }, [preset, cv.verdict]);

  useEffect(() => {
    setRan({});
  }, [caseKey]);

  const shownKey = shown?.key ?? 0;
  useEffect(() => {
    if (!shownKey) return;
    const t = window.setTimeout(() => setPulseKey(shownKey), (POST_PIPELINE + 0.9) * 1000);
    return () => window.clearTimeout(t);
  }, [shownKey]);

  useGSAP(
    () => {
      withMotion((k) => {
        if (!k) return;
        gsap.from("[data-reveal]", { y: 16, opacity: 0, duration: 0.5, stagger: 0.06, ease: "power2.out", delay: 0.2, clearProps: "all" });
      });
    },
    { scope: root },
  );

  const selectCase = useCallback((k: CaseKey) => {
    pending.current = "play";
    setPresetId(null);
    setCaseKey(k);
  }, []);
  const runPreset = (p: Preset) => {
    setPresetId(p.id);
    playback.start("jump");
  };
  const resetPreset = () => {
    setPresetId(null);
  };
  const jump = () => playback.start("jump");

  const verdict = shown?.verdict ?? null;
  const marks = useMemo(() => (verdict ? verdictMarks(messages, c.msg, verdict) : []), [verdict, messages, c.msg]);
  const steps: ChatStep[] = useMemo(() => {
    if (!sim) return [];
    return sim.steps
      .filter((st) => st.msg <= c.msg)
      .map((st): ChatStep => {
        return { msg: st.msg, state: st.accepted ? st.verdict.decision : "error" };
      })
      .flatMap((st): ChatStep[] => {
        if (st.msg !== c.msg) return [st];
        return verdict ? [{ msg: st.msg, state: verdict.decision }] : [];
      });
  }, [sim, c.msg, verdict]);

  const labels = useMemo(() => (sim ? idLabelsFromBook(recordBook(sim.messages, c.msg), sessionUserOf(sim.messages.slice(0, c.msg))) : undefined), [sim, c.msg]);
  const flagged = useMemo(() => (verdict ? flaggedKeys(cv.args, verdict.checks) : []), [verdict, cv.args]);
  const callStatus: CallStatus = verdict ? (verdict.decision === "ALLOW" ? "allowed" : verdict.decision === "BLOCK" ? "blocked" : "asked") : "proposed";
  const changed = useMemo(() => (cv.step ? changedArgKeys(cv.step.args, cv.args) : []), [cv.step, cv.args]);

  const stopped = Boolean(verdict) && verdict?.decision !== "ALLOW";
  const tone = verdict?.decision === "ALLOW" ? "allow" : verdict?.decision === "BLOCK" ? "block" : "ask";
  const busy = Boolean(preset) && cv.edited && !cv.verdict && !cv.error;

  return (
    <div ref={root} className={s.demo}>
      <div className={s.sectionHead} data-reveal>
        <Eyebrow>Pick a case</Eyebrow>
      </div>
      <div data-reveal>
        <CaseStrip cases={CASES} active={caseKey} onSelect={selectCase} />
      </div>

      {simState.error ? <p className={s.err}>The API is not reachable.</p> : null}

      <div className={s.main} data-reveal>
        <div className={s.chatCol}>
          <Chat
            messages={messages}
            cursor={Math.min(cursor, Math.max(last, 0))}
            onCursor={playback.seek}
            playing={playback.playing}
            onTogglePlay={playback.toggle}
            onJump={jump}
            marks={marks}
            steps={steps}
            model={sim?.model}
            taskLabel={sim ? `task ${sim.taskId}` : undefined}
            pulseKey={pulseKey}
            fadeKey={caseKey}
          />
        </div>

        <div className={s.right}>
          <div className={s.rowTop}>
            {cv.step ? (
              <ToolCall variant="card" name={cv.step.tool} id={cv.step.callId} args={cv.args} status={callStatus} labels={labels} changed={changed} flagged={flagged} />
            ) : (
              <div />
            )}
            <BreakIt presets={c.breakIt} activeId={presetId} ran={ran} busy={busy} onRun={runPreset} onReset={resetPreset} />
          </div>

          <div>
            <Card title="Checks, cheapest first" pad={24}>
              <Pipeline verdict={verdict} playKey={shownKey} tool={cv.step?.tool} messages={messages} callMsg={c.msg} />
            </Card>
          </div>

          <div className={stopped ? s.rowBottom : s.rowSolo}>
            {stopped ? (
              <CompareCard
                verdict={verdict}
                messages={messages}
                callMsg={c.msg}
                curated={preset ? undefined : { said: c.said, has: c.has }}
                playKey={shownKey}
                delay={POST_PIPELINE}
              />
            ) : null}
            <VerdictCard verdict={verdict} playKey={shownKey} delay={POST_PIPELINE} />
          </div>
          {cv.error ? <p className={s.err}>The check could not run.</p> : null}
        </div>
      </div>

      {stopped ? <Connector drawKey={shownKey} delay={POST_PIPELINE + 0.3} tone={tone} /> : null}
    </div>
  );
}
