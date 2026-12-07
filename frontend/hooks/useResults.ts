"use client";
import { api, type ResultsFile } from "@/lib/api";
import { useAsync } from "./useAsync";

export function useResults() {
  return useAsync<ResultsFile>(() => api.results(), "results");
}
