"use client";
/**
 * /try: paste a call, get a verdict. Left: preset, tool name, args JSON, conversation JSON,
 * data source. Right: the call as a ToolCall card, the reason and the checks. Below: the same
 * request as curl, TypeScript and Python. Nothing is executed.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ApiError, checkCall, type AegisMessage, type CheckRequest, type CheckResult } from "@/lib/v1";
import { flaggedKeys } from "@/lib/flagged";
import { idLabelsFromResolved } from "@/lib/idLabels";
import { MESSAGES, PRESETS, RECORDS, presetById, type PresetId } from "@/lib/presets";
import { changedArgKeys } from "@/lib/callView";
import { ToolCall, type CallStatus } from "@/components/tool/ToolCall";
import { Segmented, Card, DecisionBadge } from "@/components/ui";
import { CodeTabs } from "./CodeTabs";
import s from "./try.module.css";

type Source = "reference" | "records";
const SOURCES = [
  { value: "reference", label: "Built-in retail data" },
  { value: "records", label: "Records in the request" },
] as const;

const pretty = (v: unknown) => JSON.stringify(v, null, 2);

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

function parseObject(text: string): Parsed<Record<string, unknown>> {
  try {
    const v: unknown = JSON.parse(text);
    if (v && typeof v === "object" && !Array.isArray(v)) return { ok: true, value: v as Record<string, unknown> };
    return { ok: false, error: "Expected a JSON object." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Invalid JSON." };
  }
}

function parseMessages(text: string): Parsed<AegisMessage[]> {
  try {
    const v: unknown = JSON.parse(text);
    return Array.isArray(v) ? { ok: true, value: v as AegisMessage[] } : { ok: false, error: "Expected a JSON array." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Invalid JSON." };
  }
}

const STATUS: Record<CheckResult["decision"], CallStatus> = { ALLOW: "allowed", ASK: "asked", BLOCK: "blocked" };

export function TryView() {
  const [presetId, setPresetId] = useState<PresetId>("correct");
  const first = presetById("correct");
  const [tool, setTool] = useState(first.call.name);
  const [argsText, setArgsText] = useState(pretty(first.call.args));
  const [msgText, setMsgText] = useState(pretty(MESSAGES));
  const [source, setSource] = useState<Source>("reference");
  const [result, setResult] = useState<CheckResult | null>(null);
  const [sent, setSent] = useState<CheckRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);

  const args = useMemo(() => parseObject(argsText), [argsText]);
  const msgs = useMemo(() => parseMessages(msgText), [msgText]);
  const request: CheckRequest | null = useMemo(() => {
    if (!args.ok || !msgs.ok || !tool.trim()) return null;
    return {
      messages: msgs.value,
      call: { name: tool.trim(), args: args.value },
      state: source === "reference" ? { source: "reference" } : { source: "records", records: RECORDS },
    };
  }, [args, msgs, tool, source]);

  const run = useCallback(async (req: CheckRequest | null) => {
    if (!req) return;
    const n = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const r = await checkCall(req);
      if (n !== seq.current) return;
      setResult(r);
      setSent(req);
    } catch (e) {
      if (n !== seq.current) return;
      setError(e instanceof ApiError ? e.message : "The check could not run.");
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, []);

  // first verdict on load; later checks run from the button or a preset
  useEffect(() => {
    void run({ messages: MESSAGES, call: first.call, state: { source: "reference" } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (id: PresetId) => {
    const p = presetById(id);
    setPresetId(id);
    setTool(p.call.name);
    setArgsText(pretty(p.call.args));
    void run({ messages: msgs.ok ? msgs.value : MESSAGES, call: p.call, state: source === "reference" ? { source: "reference" } : { source: "records", records: RECORDS } });
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void run(request);
    }
  };

  const base = presetById(presetId).call.args;
  const shownArgs = sent?.call.args ?? base;
  const changed = changedArgKeys(base, shownArgs);
  const labels = result ? idLabelsFromResolved(result.resolved, result.sessionUser) : undefined;
  const flagged = result ? flaggedKeys(shownArgs, result.checks) : [];
  const bad = result?.checks.filter((c) => c.status === "fail" || c.status === "ask" || c.status === "warn") ?? [];
  const good = result?.checks.filter((c) => c.status === "pass") ?? [];
  const invalid = !args.ok || !msgs.ok;
  const count = msgs.ok ? msgs.value.length : 0;

  return (
    <div className={s.page} onKeyDown={onKey}>
      <header className={s.head}>
        <h1 className="display">Try a call</h1>
        <p className={s.lede}>Edit the call or the conversation and press Check. Nothing is executed.</p>
      </header>

      <div className={s.grid}>
        <Card pad={24} className={s.form}>
          <Segmented ariaLabel="Preset" options={PRESETS.map((p) => ({ value: p.id, label: p.label }))} value={presetId} onChange={pick} />
          <label className={s.field}>
            <span className={s.lab}>Tool name</span>
            <input className={s.input} value={tool} onChange={(e) => setTool(e.target.value)} spellCheck={false} />
          </label>
          <label className={s.field}>
            <span className={s.lab}>Arguments (JSON)</span>
            <textarea className={s.area} rows={5} value={argsText} onChange={(e) => setArgsText(e.target.value)} spellCheck={false} aria-invalid={!args.ok} />
            {!args.ok ? <span className={s.err}>{args.error}</span> : null}
          </label>
          <details className={s.more}>
            <summary>Conversation ({count} messages)</summary>
            <textarea className={s.area} rows={12} value={msgText} onChange={(e) => setMsgText(e.target.value)} spellCheck={false} aria-label="Conversation JSON" aria-invalid={!msgs.ok} />
            {!msgs.ok ? <span className={s.err}>{msgs.error}</span> : null}
          </details>
          <Segmented ariaLabel="Data source" options={SOURCES} value={source} onChange={setSource} />
          <button type="button" className={s.go} disabled={invalid || loading} onClick={() => void run(request)}>
            {loading ? "Checking" : "Check"}
            <kbd className={s.kbd}>Ctrl Enter</kbd>
          </button>
        </Card>

        <div className={`${s.out} ${loading ? s.dim : ""}`} aria-live="polite">
          {error ? <p className={s.apiErr}>{error}</p> : null}
          {result ? (
            <>
              <ToolCall variant="card" name={sent?.call.name ?? tool} args={shownArgs} status={STATUS[result.decision]} labels={labels} changed={changed} flagged={flagged} />
              <Card pad={20} className={s.verdict}>
                <div className={s.vTop}>
                  <DecisionBadge decision={result.decision} sub={false} />
                  <span className={s.meta}>
                    {result.decidedAt === null ? "not checked" : `decided at tier ${result.decidedAt}`}, {result.latencyMs} ms
                  </span>
                </div>
                {result.decidedAt === null ? (
                  <p className={s.reason}>This is a {result.call.kind === "read" ? "read" : "unknown"} tool, so it is not checked.</p>
                ) : result.reason ? (
                  <p className={s.reason}>{result.reason}</p>
                ) : (
                  <p className={s.reason}>Nothing to send back. The call can run.</p>
                )}
                {bad.length ? (
                  <ul className={s.checks}>
                    {bad.map((c) => (
                      <li key={c.id} className={`${s.check} ${c.status === "fail" ? s.cFail : s.cAsk}`}>
                        <b>{c.label}</b>
                        <span>{c.message}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {good.length ? (
                  <details className={s.passed}>
                    <summary>{good.length} passed</summary>
                    <ul className={s.checks}>
                      {good.map((c) => (
                        <li key={c.id} className={s.check}>
                          <b>{c.label}</b>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </Card>
            </>
          ) : !error ? (
            <p className={s.wait}>Checking.</p>
          ) : null}
        </div>
      </div>

      {sent ? <CodeTabs request={sent} /> : null}
    </div>
  );
}
