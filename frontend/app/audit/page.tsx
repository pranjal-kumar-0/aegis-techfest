import { notFound } from "next/navigation";
import { AuditView } from "@/components/audit/AuditView";

export const dynamic = "force-dynamic";

/** Internal labelling tool. Hidden in production unless NEXT_PUBLIC_AEGIS_AUDIT=1. */
export default function AuditPage() {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_AEGIS_AUDIT !== "1") notFound();
  return <AuditView />;
}
