import type { Metadata } from "next";
import { DocsShell } from "@/components/docs/docs-shell";

export const metadata: Metadata = {
  title: "Documentation | MyBaaS",
  description: "Explore MyBaaS guides for projects, database, authentication, storage, real-time, and settings.",
};

export default function DocumentationPage() {
  return <DocsShell slug="introduction" />;
}
