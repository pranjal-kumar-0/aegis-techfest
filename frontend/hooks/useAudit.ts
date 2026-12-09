"use client";
import { api, type Agreement, type AuditDetail, type AuditListItem } from "@/lib/api";
import { useAsync } from "./useAsync";

export function useAuditUnits(labeller: string, version: number) {
  return useAsync<AuditListItem[]>(() => api.auditUnits(labeller || undefined), `${labeller}|${version}`);
}

/** Gold is requested only once the labeller has labelled this unit. */
export function useAuditUnit(id: string | null, reveal: boolean) {
  return useAsync<AuditDetail>(id ? () => api.auditUnit(id, reveal) : null, `${id ?? ""}|${reveal}`);
}

export function useAgreement(version: number) {
  return useAsync<Agreement>(() => api.agreement(), `agreement|${version}`);
}
