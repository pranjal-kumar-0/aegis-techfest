"use client";
import { useCallback, useEffect, useState } from "react";
import type { Message } from "@/lib/api";
import { prefersReducedMotion } from "@/lib/gsap";

/**
 * Cursor and play state for the conversation. Play reveals one message at a time (500 ms,
 * 800 ms before a customer message) and stops on the last one, the case's write call.
 * start("play") rewinds and plays, start("jump") shows the whole conversation at once.
 */
export function usePlayback(messages: Message[] | null) {
  const last = messages ? messages.length - 1 : -1;
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing || !messages) return;
    if (cursor >= last) {
      setPlaying(false);
      return;
    }
    const next = messages[cursor + 1];
    const t = window.setTimeout(() => setCursor((c) => c + 1), next?.role === "user" ? 800 : 500);
    return () => window.clearTimeout(t);
  }, [playing, cursor, last, messages]);

  const start = useCallback(
    (mode: "play" | "jump") => {
      if (mode === "jump" || prefersReducedMotion()) {
        setPlaying(false);
        setCursor(Math.max(last, 0));
      } else {
        setCursor(0);
        setPlaying(true);
      }
    },
    [last],
  );

  const toggle = useCallback(() => {
    if (playing) setPlaying(false);
    else {
      if (cursor >= last) setCursor(0);
      setPlaying(true);
    }
  }, [playing, cursor, last]);

  const seek = useCallback((i: number) => {
    setPlaying(false);
    setCursor(i);
  }, []);

  return { cursor, playing, last, start, toggle, seek, setCursor };
}
