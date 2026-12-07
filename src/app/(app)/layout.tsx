import { headers } from "next/headers";

import { AppLayout } from "@/components/layout";
import type { Viewer } from "@/components/layout/viewer";
import { getWorkspaceContext } from "@/lib/workspace/context";

/**
 * Layout for every signed-in page (the `(app)` route group; the group name is
 * not part of any URL).
 *
 * The application shell (sidebar, top bar, search) lives here instead of in
 * each page, so it stays mounted while navigating: only the page content
 * re-renders, and the per-route `loading.tsx` / `error.tsx` boundaries render
 * inside the shell. Public routes such as /login sit outside this group.
 *
 * Authentication is unchanged: the proxy redirects requests without a session
 * cookie, and each page still resolves its workspace with
 * `getPageWorkspaceContext()`. The layout only reads who is signed in, for the
 * account menu; without a valid session it renders no account details and
 * leaves the redirect to the page.
 */
async function loadViewer(): Promise<Viewer | null> {
  try {
    const ctx = await getWorkspaceContext(new Request("http://localhost", { headers: await headers() }));
    return { name: ctx.user.name, email: ctx.user.email, workspaceName: ctx.workspaceName };
  } catch {
    return null;
  }
}

export default async function SignedInLayout({ children }: { children: React.ReactNode }) {
  const viewer = await loadViewer();
  return <AppLayout viewer={viewer}>{children}</AppLayout>;
}
