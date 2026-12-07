import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

import { proxy } from "@/proxy";

const original = { ...process.env };
afterEach(() => {
  process.env = { ...original };
});

function req(path: string, cookie?: string) {
  return new NextRequest(`http://localhost${path}`, { headers: cookie ? { cookie } : {} });
}

describe("proxy", () => {
  it("redirects pages to /login with next= when sign-in is required and there is no session", () => {
    process.env = { ...original, NODE_ENV: "production" };
    const res = proxy(req("/jobs?q=chemist"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost/login?next=%2Fjobs%3Fq%3Dchemist");
  });

  it("lets requests with a session cookie through (the page validates it)", () => {
    process.env = { ...original, NODE_ENV: "production" };
    const res = proxy(req("/jobs", "lga_session=abc"));
    expect(res.headers.get("location")).toBeNull();
  });

  it("always serves /login when sign-in is required", () => {
    process.env = { ...original, NODE_ENV: "production" };
    expect(proxy(req("/login")).headers.get("location")).toBeNull();
  });

  it("sends /login to / in open-access mode", () => {
    process.env = { ...original, NODE_ENV: "development", LGA_SHARED_WORKSPACE: "true" };
    expect(proxy(req("/login")).headers.get("location")).toBe("http://localhost/");
    expect(proxy(req("/jobs")).headers.get("location")).toBeNull();
  });
});
