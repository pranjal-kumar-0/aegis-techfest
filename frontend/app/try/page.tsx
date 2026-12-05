import type { Metadata } from "next";
import { TryView } from "@/components/try/TryView";

export const metadata: Metadata = { title: "Try a call" };

export default function TryPage() {
  return (
    <div className="container">
      <TryView />
    </div>
  );
}
