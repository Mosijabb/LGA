import { CheckCircle2 } from "lucide-react";

import { safeNextPath } from "@/lib/workspace/access-mode";

import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

const HIGHLIGHTS = [
  "Searches public job boards and company career sites for you",
  "Scores every role against your Master CV, with the reasons",
  "Prepares a tailored CV and cover letter for strong matches",
];

function BrandMark({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <span
      className={
        size === "lg"
          ? "flex size-9 items-center justify-center rounded-md bg-white/15 text-[16px] font-bold text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.25)]"
          : "flex size-8 items-center justify-center rounded bg-gradient-to-br from-indigo-500 to-indigo-700 text-[14px] font-bold text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]"
      }
      aria-hidden
    >
      L
    </span>
  );
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);

  return (
    <main className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* Brand panel (large screens only). */}
      <section
        aria-label="About LGA"
        className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-700 to-indigo-900 p-12 text-white lg:flex lg:flex-col"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 size-[420px] rounded-full bg-white/10 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-32 -left-16 size-[360px] rounded-full bg-indigo-400/20 blur-3xl"
        />
        <div className="relative flex items-center gap-3">
          <BrandMark size="lg" />
          <span>
            <b className="block text-[16px] leading-tight">Lagomium Job Agent</b>
            <span className="block text-[13px] text-indigo-100">Job search workspace</span>
          </span>
        </div>
        <div className="relative mt-auto max-w-[440px] space-y-6">
          <h2 className="text-[30px] font-[650] leading-[1.15] tracking-[-0.02em]">
            Spend your time on the applications that fit.
          </h2>
          <ul className="space-y-3" role="list">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex gap-3 text-[14.5px] leading-snug text-indigo-50">
                <CheckCircle2 className="mt-0.5 size-[18px] flex-none text-indigo-200" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative mt-12 text-[12.5px] text-indigo-200">Private workspace. Accounts are created by the owner.</p>
      </section>

      {/* Sign-in form. */}
      <div className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-[380px]">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <BrandMark />
            <span>
              <b className="block text-[15px] leading-tight text-foreground">LGA</b>
              <span className="block text-[12.5px] text-muted-foreground">Job search workspace</span>
            </span>
          </div>
          <h1 className="text-[24px] font-[650] tracking-[-0.02em] text-foreground">Sign in</h1>
          <p className="mb-7 mt-1 text-[14px] text-muted-foreground">Use the account created for this workspace.</p>
          <LoginForm next={next} />
        </div>
      </div>
    </main>
  );
}
