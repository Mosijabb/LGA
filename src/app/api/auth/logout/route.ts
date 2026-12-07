import { revokeSession, serializeClearedSessionCookie, tokenFromCookieHeader } from "@/lib/auth/session";
import { ok } from "@/lib/api/handlers";

export const dynamic = "force-dynamic";

/** POST /api/auth/logout — revoke the current session and clear its cookie. */
export async function POST(request: Request) {
  const token = tokenFromCookieHeader(request.headers.get("cookie"));
  await revokeSession(token);
  return ok({ signedOut: true }, { headers: { "Set-Cookie": serializeClearedSessionCookie() } });
}
