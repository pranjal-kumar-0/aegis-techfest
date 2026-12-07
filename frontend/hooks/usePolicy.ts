"use client";
import { api, type PolicyClauses, type PolicyReplay } from "@/lib/api";
import { useAsync } from "./useAsync";

export const usePolicyClauses = (version: number) => useAsync<PolicyClauses>(() => api.policyClauses(), `policy-${version}`);
/** Replay takes a few seconds on the server, so it loads on its own after the clause list. */
export const usePolicyReplay = () => useAsync<PolicyReplay>(() => api.policyReplay("drafts"), "policy-replay");
