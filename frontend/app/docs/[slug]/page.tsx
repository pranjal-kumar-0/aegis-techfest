import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Markdown } from "@/components/docs/Markdown";
import { DOCS, readDoc } from "@/lib/docs";

export const dynamicParams = false;

type Params = Promise<{ slug: string }>;

export function generateStaticParams() {
  return DOCS.filter((d) => d.slug).map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  return { title: DOCS.find((d) => d.slug === slug)?.title ?? "Docs" };
}

export default async function DocPage({ params }: { params: Params }) {
  const { slug } = await params;
  const doc = readDoc(slug);
  if (!doc) notFound();
  return <Markdown source={doc.body} />;
}
