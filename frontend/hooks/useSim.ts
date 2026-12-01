"use client";
import type { SimDetail } from "@/lib/api";
import { loadSim } from "@/lib/simCache";
import { useAsync } from "./useAsync";

export function useSim(id: string | null) {
  return useAsync<SimDetail>(id ? () => loadSim(id) : null, id ?? "");
}
