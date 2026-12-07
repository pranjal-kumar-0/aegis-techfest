"use client";
/**
 * The /policy screen. Loads the clause list (rules drafted from the retail policy) and, separately,
 * the replay numbers. Left: clauses with a status badge. Right: the selected clause with its rule,
 * gate result, replay numbers and Approve or Reject. The top strip counts rules, clauses with no rule
 * and rejected drafts. Approved rules are stored only; the live checker does not use them.
 */
import { useMemo, useRef, useState } from "react";
import { ApiError, api, type PolicyClause } from "@/lib/api";
import { usePolicyClauses, usePolicyReplay } from "@/hooks/usePolicy";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import { Card, Eyebrow, MonoTag, Segmented, StatTile } from "@/components/ui";
import { ErrorNote } from "@/components/common/ErrorNote";
import { RuleDetail } from "./RuleDetail";
import s from "./policy.module.css";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "rule", label: "Rules" },
  { value: "no_rule", label: "No rule" },
  { value: "rejected", label: "Rejected" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

const TONE = { rule: "accent", no_rule: "ask", rejected: "block", undrafted: "neutral" } as const;
const WORD = { rule: "rule", no_rule: "no rule", rejected: "rejected", undrafted: "not drafted" } as const;

function Hero() {
  return (
    <div className={s.hero} data-load>
      <h1 className="display">
        <span data-line>Policy studio.</span>
        <br />
        <span data-line className="accent">
          Sentences to rules.
        </span>
      </h1>
      <p className={s.lede}>A model drafts one rule per sentence. Code checks its shape and replays it. A person decides.</p>
    </div>
  );
}

export function PolicyView() {
  const [version, setVersion] = useState(0);
  const { data, error, loading } = usePolicyClauses(version);
  const replay = usePolicyReplay();
  const [filter, setFilter] = useState<Filter>("all");
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const ready = Boolean(data);

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      withMotion((k) => {
        if (!k) return;
        gsap.from(el.querySelectorAll("[data-line]"), { y: 24, opacity: 0, duration: 0.7 * k, stagger: 0.1, ease: "power2.out" });
        gsap.from(el.querySelectorAll("[data-load]:not([data-line])"), { y: 16, opacity: 0, duration: 0.5 * k, stagger: 0.06, ease: "power2.out", clearProps: "all" });
      });
    },
    { scope: root, dependencies: [ready] },
  );

  const shown = useMemo(() => (data?.clauses ?? []).filter((c) => filter === "all" || c.status === filter), [data, filter]);
  const stats = useMemo(() => new Map((replay.data?.rules ?? []).map((r) => [r.ruleId, r])), [replay.data]);
  const current: PolicyClause | undefined = data?.clauses.find((c) => c.id === picked) ?? shown[0];

  async function decide(c: PolicyClause, d: "approve" | "reject") {
    if (!c.ruleId) return;
    setBusy(true);
    setFailure(null);
    try {
      await api.policyDecide(c.ruleId, d);
      setVersion((v) => v + 1);
    } catch (e) {
      setFailure(e instanceof ApiError ? e.message : "Could not save the decision.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <div ref={root} className={`container ${s.page}`}>
        <Hero />
        {loading ? <Card dashed><Eyebrow>Loading</Eyebrow><p className={s.muted}>Reading the drafted rules.</p></Card> : <ErrorNote error={error} />}
      </div>
    );
  }

  const { summary, meta } = data;
  return (
    <div ref={root} className={`container ${s.page}`}>
      <Hero />
      <p className={s.note} data-load>
        {data.note}
        {meta.stale ? " The policy file changed since these drafts were made." : ""}
      </p>

      <div className={s.strip} data-load>
        <StatTile label="Rules drafted" value={summary.rule} tone="accent" caption={`${summary.approved} approved`} />
        <StatTile label="No rule" value={summary.no_rule} tone="ask" caption="not checked" />
        <StatTile label="Rejected by gates" value={summary.rejected} tone="block" />
        <StatTile label="Clauses" value={summary.clauses} caption={meta.model ?? undefined} />
      </div>

      <div data-load>
        <Segmented ariaLabel="Filter clauses" options={FILTERS} value={filter} onChange={setFilter} />
      </div>

      <div className={s.cols} data-load>
        <ul className={s.list} aria-label="Policy clauses">
          {shown.map((c, i) => (
            <li key={c.id}>
              {i === 0 || shown[i - 1]!.section !== c.section ? <div className={s.section}>{c.section}</div> : null}
              <button
                type="button"
                className={`${s.item} ${c.status === "no_rule" ? s.itemGap : ""} ${current?.id === c.id ? s.itemOn : ""}`}
                aria-current={current?.id === c.id}
                onClick={() => setPicked(c.id)}
              >
                <span className={s.itemText}>{c.text}</span>
                <MonoTag tone={TONE[c.status]}>{WORD[c.status]}</MonoTag>
                {c.review && c.review !== "pending" ? <MonoTag tone={c.review === "approved" ? "allow" : "dark"}>{c.review}</MonoTag> : null}
              </button>
            </li>
          ))}
        </ul>
        {current ? (
          <div className={s.right}>
            <RuleDetail clause={current} replay={current.ruleId ? stats.get(current.ruleId) : undefined} replayLoading={replay.loading} busy={busy} onDecide={(d) => decide(current, d)} />
            {failure ? <p className={s.alert}>{failure}</p> : null}
          </div>
        ) : (
          <Card dashed>
            <p className={s.muted}>No clauses in this filter.</p>
          </Card>
        )}
      </div>
    </div>
  );
}
