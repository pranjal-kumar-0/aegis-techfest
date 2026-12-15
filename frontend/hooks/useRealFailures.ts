"use client";
import { api, type AdjudicatedFile, type CleanFile, type RealFailuresFile } from "@/lib/api";
import { useAsync } from "./useAsync";

export function useRealFailures() {
  return useAsync<RealFailuresFile>(() => api.realFailures(), "real-failures");
}

export function useRealFailuresClean() {
  return useAsync<CleanFile>(() => api.realFailuresClean(), "real-failures-clean");
}

export function useAdjudicated() {
  return useAsync<AdjudicatedFile>(() => api.adjudicated(), "adjudicated");
}
