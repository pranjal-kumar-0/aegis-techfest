"use client";
import { api, type CleanFile, type RealFailuresFile } from "@/lib/api";
import { useAsync } from "./useAsync";

export function useRealFailures() {
  return useAsync<RealFailuresFile>(() => api.realFailures(), "real-failures");
}

export function useRealFailuresClean() {
  return useAsync<CleanFile>(() => api.realFailuresClean(), "real-failures-clean");
}
