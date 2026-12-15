import { AppShell } from "@/components/app-shell";
import type { Metadata } from "next";
import localFont from "next/font/local";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const geist = localFont({
  src: "./fonts/geist-latin.woff2",
  variable: "--font-geist",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TESIS Console",
  description:
    "Observer and control console for TESIS, an academic benchmark harness evaluating LLM agents against locally sandboxed DVWA and OWASP crAPI fixtures.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={geist.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} /></head>
      <body><AppShell>{children}</AppShell></body>
    </html>
  );
}
