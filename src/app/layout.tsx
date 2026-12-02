import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import { ToastProvider } from "@/lib/feedback/toast";

/**
 * Root layout for the template.
 *
 * Installs:
 *  - the Inter font family (exposed as `--font-inter` for Tailwind)
 *  - the `next-themes` provider that supports light / dark / system
 *    and persists the choice in `localStorage`
 *
 * The `data-theme` attribute is what the design tokens in `globals.css`
 * key off (`@custom-variant dark (&:is(.dark *))`). `suppressHydrationWarning`
 * is required because `next-themes` reads `localStorage` on the client.
 */
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: {
    default: "AppTemplate",
    template: "%s · AppTemplate",
  },
  description:
    "A reusable Next.js App Router SaaS starter with a server-side OpenRouter integration.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.variable}>
        <ThemeProvider
          attribute="data-theme"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <ToastProvider />
        </ThemeProvider>
      </body>
    </html>
  );
}