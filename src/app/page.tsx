/**
 * LGA entry point at `/`.
 *
 * Login and signup have been removed for now, so there is no session and no
 * workspace. Workspace pages (e.g. `/dashboard`) require a session and would
 * fail without one, so the root route does not redirect to them. It shows a
 * static notice instead.
 */
export default function Home() {
  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="max-w-md space-y-3 text-center">
        <h1 className="text-2xl font-bold text-foreground">LGA</h1>
        <p className="text-sm text-muted-foreground">
          Sign-in is currently disabled. Workspace pages need an active session, so they are unavailable until
          authentication is restored.
        </p>
      </div>
    </main>
  );
}
