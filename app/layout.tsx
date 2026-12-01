import type { Metadata } from "next";
import "@fontsource/inter/300.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/inter/800.css";
import "@fontsource/geist-mono/400.css";
import "@fontsource/geist-mono/500.css";
import "@fontsource/geist-mono/600.css";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { PharmaProvider } from "@/components/pharma/pharma-provider";

export const metadata: Metadata = {
  title: "PharmaCare – Pharmacy Management System",
  description:
    "100% Offline single-branch pharmacy POS, inventory, batch expiry tracking, prescriptions, accounting, and reports.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full flex flex-col bg-white dark:bg-[#0b1120] transition-colors duration-300">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <PharmaProvider>{children}</PharmaProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
