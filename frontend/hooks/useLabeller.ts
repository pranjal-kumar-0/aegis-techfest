"use client";
import { useCallback, useEffect, useState } from "react";

const KEY = "aegis.labeller";

/** The labeller's name, kept in localStorage between sessions. */
export function useLabeller() {
  const [name, setName] = useState("");
  useEffect(() => {
    setName(window.localStorage.getItem(KEY) ?? "");
  }, []);
  const save = useCallback((n: string) => {
    const v = n.trim().slice(0, 40);
    setName(v);
    if (v) window.localStorage.setItem(KEY, v);
    else window.localStorage.removeItem(KEY);
  }, []);
  return [name, save] as const;
}
