import { AppLayout } from "@/components/layout";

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
 * `getPageWorkspaceContext()`.
 */
export default function SignedInLayout({ children }: { children: React.ReactNode }) {
  return <AppLayout>{children}</AppLayout>;
}
