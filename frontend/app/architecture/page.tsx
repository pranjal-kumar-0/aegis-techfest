import type { Metadata } from "next";
import { ArchitectureView } from "@/components/architecture/ArchitectureView";

export const metadata: Metadata = { title: "Architecture" };

export default function ArchitecturePage() {
  return (
    <div className="container">
      <ArchitectureView />
    </div>
  );
}
