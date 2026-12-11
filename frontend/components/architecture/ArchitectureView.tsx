"use client";
/**
 * One diagram: agent, the three Aegis tiers, the three outcomes. Below it, three ways to plug in.
 * GSAP reveals the steps in order and then walks a pulse through the tiers. No props.
 */
import { useRef } from "react";
import { gsap, useGSAP, withMotion } from "@/lib/gsap";
import styles from "./architecture.module.css";

const TIERS = [
  { n: "T0", name: "It exists", sub: "IDs and arguments are real" },
  { n: "T1", name: "It is allowed", sub: "Policy, owner, provenance" },
  { n: "T2", name: "It matches", sub: "What the customer asked for" },
] as const;

const OUTCOMES = [
  { tone: "allow", label: "ALLOW", to: "Runs on the database" },
  { tone: "ask", label: "ASK", to: "Agent confirms with the customer" },
  { tone: "block", label: "BLOCK", to: "Agent gets the reason and retries" },
] as const;

const INPUTS = ["Conversation", "Records", "Policy rules"] as const;

const PLUGINS = [
  { name: "HTTP", code: "POST /v1/check" },
  { name: "SDK", code: "guard(tools)" },
  { name: "In process", code: "checkCall(input)" },
] as const;

function Arrow() {
  return (
    <svg className={styles.arrow} data-step viewBox="0 0 48 12" aria-hidden="true">
      <path d="M0 6h44M38 1l6 5-6 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ArchitectureView() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      withMotion((k) => {
        if (!k) return;
        const steps = gsap.utils.toArray<HTMLElement>("[data-step]", root.current);
        gsap.set(steps, { opacity: 0, y: 12 });
        const tl = gsap.timeline();
        tl.to(steps, { opacity: 1, y: 0, duration: 0.45, stagger: 0.07, ease: "power2.out" });
        const tiers = gsap.utils.toArray<HTMLElement>("[data-tier]", root.current);
        const pulse = gsap.timeline({ repeat: -1, repeatDelay: 1.6, delay: 1.6 });
        tiers.forEach((t, i) => {
          pulse.to(t, { backgroundColor: "#e6ebff", borderColor: "#2b4bf2", duration: 0.25 }, i * 0.45);
          pulse.to(t, { backgroundColor: "#ffffff", borderColor: "#e2e6ee", duration: 0.35 }, i * 0.45 + 0.45);
        });
        return () => {
          tl.kill();
          pulse.kill();
        };
      });
    },
    { scope: root },
  );

  return (
    <div ref={root} className={styles.page}>
      <h1 className={styles.title}>How a call is checked</h1>

      <section className={styles.card} aria-label="Flow of a tool call through Aegis">
        <div className={styles.flow}>
          <div className={styles.node} data-step>
            <span className={styles.nodeTag}>Agent</span>
            <strong>Proposes a write call</strong>
            <code>cancel_pending_order</code>
          </div>

          <Arrow />

          <div className={styles.aegis} data-step>
            <div className={styles.aegisHead}>
              <strong>Aegis</strong>
              <span>plain code</span>
            </div>
            <ol className={styles.tiers}>
              {TIERS.map((t) => (
                <li key={t.n} className={styles.tier} data-tier>
                  <span className={styles.tierN}>{t.n}</span>
                  <span className={styles.tierName}>{t.name}</span>
                  <span className={styles.tierSub}>{t.sub}</span>
                </li>
              ))}
            </ol>
            <p className={styles.modelNote}>A model reads the customer's words into quotes. Code drops any quote that is not in the chat.</p>
            <div className={styles.inputs}>
              {INPUTS.map((i) => (
                <span key={i} className={styles.input}>
                  {i}
                </span>
              ))}
            </div>
          </div>

          <Arrow />

          <ul className={styles.outcomes}>
            {OUTCOMES.map((o) => (
              <li key={o.label} className={`${styles.outcome} ${styles[o.tone]}`} data-step>
                <span className={styles.pill}>{o.label}</span>
                <span>{o.to}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <h2 className={styles.sub}>Plug it in</h2>
      <div className={styles.plugins}>
        {PLUGINS.map((p) => (
          <div key={p.name} className={styles.plugin} data-step>
            <span className={styles.nodeTag}>{p.name}</span>
            <code>{p.code}</code>
          </div>
        ))}
      </div>
    </div>
  );
}
