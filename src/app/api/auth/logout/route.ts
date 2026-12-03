import { NextResponse } from "next/server";

import { revokeSession, serializeClearedSessionCookie, tokenFromCookieHeader } from "@/lib/auth/session";
import { ok } from "@/lib/api/handlers";

export async function POST(request: Request) {
  const token = tokenFromCookieHeader(request.headers.get("cookie"));
  await revokeSession(token);
  return NextResponse.json(ok({ signedOut: true }), { headers: { "Set-Cookie": serializeClearedSessionCookie() } });
}