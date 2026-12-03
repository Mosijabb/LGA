import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import { SessionProvider } from "@/components/auth/session-provider";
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
    default: "LGA",
    template: "%s · LGA",
  },
  description: "Lagomium Job Agent — AI-powered job search and application platform",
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
          <SessionProvider>{children}</SessionProvider>
          <ToastProvider />
        </ThemeProvider>
      </body>
    </html>
  );
}