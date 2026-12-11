import type { Metadata } from "next";
import { Markdown } from "@/components/docs/Markdown";
import { readDoc } from "@/lib/docs";

export const metadata: Metadata = { title: "Docs" };

export default function DocsHome() {
  const doc = readDoc("");
  return <Markdown source={doc?.body ?? ""} />;
}
