import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocsShell } from "@/components/docs/docs-shell";
import { articles } from "@/lib/docs";

export function generateStaticParams() {
  return articles.filter(article => article.slug !== "introduction").map(article => ({ slug: article.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = articles.find(item => item.slug === slug);
  return { title: article ? `${article.title} | MyBaaS Docs` : "Page not found | MyBaaS Docs", description: article?.description };
}

export default async function DocumentationArticle({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!articles.some(article => article.slug === slug)) notFound();
  return <DocsShell key={slug} slug={slug} />;
}
