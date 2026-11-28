import type { Metadata } from "next";
import { SupportCenter } from "@/components/support/support-center";

export const metadata: Metadata = {
  title: "Support | MyBaaS",
  description: "Find answers, troubleshoot your workspace, and prepare a MyBaaS support request.",
};

export default function SupportPage() {
  return <SupportCenter />;
}
