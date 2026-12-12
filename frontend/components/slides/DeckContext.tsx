"use client";
import { createContext, useContext } from "react";

/** A skip function jumps the running slide animation to its end state and returns true if it was still running. */
export type SkipFn = () => boolean;

type DeckApi = { setSkip: (fn: SkipFn | null) => void; index: number; total: number };

export const DeckContext = createContext<DeckApi>({ setSkip: () => undefined, index: 1, total: 1 });

export function useDeck(): DeckApi {
  return useContext(DeckContext);
}
