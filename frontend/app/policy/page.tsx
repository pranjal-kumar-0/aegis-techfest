import type { Metadata } from "next";
import { PolicyView } from "@/components/policy/PolicyView";

export const metadata: Metadata = { title: "Policy studio" };

export default function PolicyPage() {
  return <PolicyView />;
}
