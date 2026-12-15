"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { DeckContext, type SkipFn } from "./DeckContext";
import { buildSlides } from "./slideList";
import { useAdjudicated, useReaderCompare, useRealFailures, useRealFailuresClean } from "@/hooks/useRealFailures";
import { usePolicyClauses } from "@/hooks/usePolicy";
import { useResults } from "@/hooks/useResults";
import s from "./slides.module.css";

const W = 1920;
const H = 1080;

function readUrl(): number {
  const n = Number.parseInt(new URLSearchParams(window.location.search).get("s") ?? "1", 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export function Deck() {
  const results = useResults();
  const real = useRealFailures();
  const clean = useRealFailuresClean();
  const policy = usePolicyClauses(0);
  const adj = useAdjudicated();
  const cmp = useReaderCompare();
  const slides = useMemo(() => buildSlides({ results, real, clean, policy, adj, cmp }), [results, real, clean, policy, adj, cmp]);
  const [notes, setNotes] = useState(false);
  const total = slides.length;

  const [want, setWant] = useState<number | null>(null);
  const [scale, setScale] = useState(1);
  const deckRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<SkipFn | null>(null);

  const cur = want === null ? 1 : Math.min(Math.max(want, 1), total);
  const live = useRef({ cur, total });
  live.current = { cur, total };

  const api = useMemo(() => ({ setSkip: (fn: SkipFn | null) => { skipRef.current = fn; }, index: cur, total }), [cur, total]);

  useEffect(() => {
    setWant(readUrl());
    setNotes(new URLSearchParams(window.location.search).get("notes") === "1");
    const onPop = () => setWant(readUrl());
    window.addEventListener("popstate", onPop);
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      window.removeEventListener("popstate", onPop);
      html.style.overflow = prev;
    };
  }, []);

  useLayoutEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / W, window.innerHeight / H));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const goTo = useCallback((n: number) => {
    // A running animation jumps to its end state first and the navigation is swallowed.
    if (skipRef.current?.()) return;
    const next = Math.min(Math.max(n, 1), live.current.total);
    if (next === live.current.cur) return;
    setWant(next);
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?s=${next}`);
  }, []);
  const step = useCallback((d: number) => goTo(live.current.cur + d), [goTo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      switch (e.key) {
        case "ArrowRight":
        case "PageDown":
        case " ":
          e.preventDefault();
          step(1);
          break;
        case "ArrowLeft":
        case "PageUp":
          e.preventDefault();
          step(-1);
          break;
        case "Home":
          e.preventDefault();
          goTo(1);
          break;
        case "End":
          e.preventDefault();
          goTo(live.current.total);
          break;
        case "f":
        case "F":
          if (document.fullscreenElement) void document.exitFullscreen();
          else void deckRef.current?.requestFullscreen?.();
          break;
        case "n":
        case "N":
          setNotes((v) => !v);
          break;
        case "Escape":
          if (document.fullscreenElement) void document.exitFullscreen();
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, step]);

  const onStageClick = (e: MouseEvent<HTMLDivElement>) => {
    if (window.getSelection()?.toString()) return;
    if ((e.target as HTMLElement).closest("button, a")) return;
    const box = e.currentTarget.getBoundingClientRect();
    step(e.clientX - box.left < box.width / 2 ? -1 : 1);
  };

  const slide = slides[cur - 1];
  return (
    <DeckContext.Provider value={api}>
      <div ref={deckRef} className={s.deck}>
        {want !== null && slide ? (
          <div className={s.stage} style={{ transform: `translate(-50%, -50%) scale(${scale})` }} onClick={onStageClick}>
            <div key={slide.id} style={{ position: "absolute", inset: 0 }}>
              {slide.render()}
            </div>
          </div>
        ) : null}
        <div className={s.chrome}>
          <span className="sr-only" aria-live="polite">Slide {cur} of {total}</span>
          <span className={s.buttons}>
            <button type="button" aria-label="Previous slide" onClick={() => step(-1)}>&lt;</button>
            <button type="button" aria-label="Next slide" onClick={() => step(1)}>&gt;</button>
          </span>
        </div>
        {notes && slide ? (
          <aside className={s.notes} aria-label="Speaker notes">
            <span className={s.notesHead}>Notes · slide {cur} of {total} · N hides</span>
            <p>{slide.notes}</p>
          </aside>
        ) : null}
        <div className={s.track}>
          <div className={s.progress} style={{ width: `${(cur / total) * 100}%` }} />
        </div>
      </div>
    </DeckContext.Provider>
  );
}
