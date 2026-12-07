import { safeNextPath } from "@/lib/workspace/access-mode";

import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-[380px]">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-[8px] bg-gradient-to-br from-indigo-500 to-indigo-700 text-[14px] font-bold text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]">
            L
          </span>
          <span>
            <b className="block text-[15px] leading-tight text-foreground">LGA</b>
            <span className="block text-[12.5px] text-muted-foreground">Job search workspace</span>
          </span>
        </div>
        <div className="rounded-[12px] border border-border bg-card p-6 shadow-[var(--shadow)]">
          <h1 className="text-[20px] font-[650] tracking-[-0.02em] text-foreground">Sign in</h1>
          <p className="mb-5 mt-1 text-[13.5px] text-muted-foreground">Use the account created for this workspace.</p>
          <LoginForm next={next} />
        </div>
      </div>
    </main>
  );
}
