import http from "node:http";
import type { AddressInfo } from "node:net";
import zlib from "node:zlib";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { ipBlockReason } from "@/lib/net/ip-policy";
import {
  SafeFetchError,
  assertPublicUrl,
  resolveAndValidate,
  safeFetch,
  validateOutboundUrl,
  type Resolver,
} from "@/lib/net/safe-fetch";

/**
 * The real policy, except that the one local test server address is allowed.
 * Everything else (including other loopback addresses) stays blocked, so the
 * tests exercise the production policy for every other address.
 */
const policy = (ip: string) => (ip === "127.0.0.1" ? null : ipBlockReason(ip));

let server: http.Server;
let port = 0;
const seen: Array<{ url: string; host: string | undefined }> = [];

beforeAll(async () => {
  server = http.createServer((req, res) => {
    seen.push({ url: req.url ?? "", host: req.headers.host });
    switch (req.url) {
      case "/feed":
        res.writeHead(200, { "Content-Type": "application/rss+xml" });
        res.end("<rss><channel><item><title>A</title></item></channel></rss>");
        return;
      case "/gzip": {
        const body = zlib.gzipSync(Buffer.from("compressed feed"));
        res.writeHead(200, { "Content-Encoding": "gzip", "Content-Length": body.length });
        res.end(body);
        return;
      }
      case "/bomb": {
        // 64 KB of zeros gzip down to a few hundred bytes: the cap must apply to
        // the decoded size, not the wire size.
        const body = zlib.gzipSync(Buffer.alloc(64 * 1024));
        res.writeHead(200, { "Content-Encoding": "gzip" });
        res.end(body);
        return;
      }
      case "/big-declared":
        res.writeHead(200, { "Content-Length": String(10 * 1024 * 1024) });
        res.end();
        return;
      case "/big-chunked":
        res.writeHead(200);
        res.write(Buffer.alloc(8 * 1024));
        res.end(Buffer.alloc(8 * 1024));
        return;
      case "/redirect-ok":
        res.writeHead(302, { Location: "/feed" });
        res.end();
        return;
      case "/redirect-metadata":
        res.writeHead(302, { Location: "http://169.254.169.254/latest/meta-data/" });
        res.end();
        return;
      case "/redirect-rebind":
        res.writeHead(301, { Location: `http://rebind.test:${port}/feed` });
        res.end();
        return;
      case "/redirect-file":
        res.writeHead(302, { Location: "file:///etc/passwd" });
        res.end();
        return;
      case "/loop":
        res.writeHead(302, { Location: "/loop" });
        res.end();
        return;
      case "/slow":
        setTimeout(() => {
          res.writeHead(200);
          res.end("late");
        }, 2_000);
        return;
      case "/missing":
        res.writeHead(404);
        res.end("nope");
        return;
      default:
        res.writeHead(500);
        res.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

/** "feed.test" -> the local server; "rebind.test" -> a private address. */
const resolver: Resolver = vi.fn(async (host: string) => {
  if (host === "feed.test") return [{ address: "127.0.0.1", family: 4 as const }];
  if (host === "rebind.test") return [{ address: "10.0.0.5", family: 4 as const }];
  if (host === "mixed.test") {
    return [
      { address: "93.184.216.34", family: 4 as const },
      { address: "127.0.0.2", family: 4 as const },
    ];
  }
  throw Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" });
});

const base = () => `http://feed.test:${port}`;

async function expectReason(promise: Promise<unknown>, kind: string, reason?: string | RegExp) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e
  );
  expect(error).toBeInstanceOf(SafeFetchError);
  expect((error as SafeFetchError).kind).toBe(kind);
  if (reason) expect((error as SafeFetchError).reason).toMatch(reason);
}

describe("validateOutboundUrl", () => {
  it.each([
    ["ftp://example.com/feed", "unsupported_scheme"],
    ["file:///etc/passwd", "unsupported_scheme"],
    ["gopher://example.com", "unsupported_scheme"],
    ["http://user:pass@example.com/", "credentials_in_url"],
    ["http://127.0.0.1/", "loopback"],
    ["http://2130706433/", "loopback"], // decimal form, canonicalised by the WHATWG parser
    ["http://0x7f.1/", "loopback"],
    ["http://[::1]/", "loopback"],
    ["http://[::ffff:169.254.169.254]/", "ipv4_mapped"],
    ["http://169.254.169.254/latest/meta-data/", "link_local"],
    ["http://10.0.0.1:8080/", "private"],
  ])("blocks %s", (url, reason) => {
    expect(() => validateOutboundUrl(url)).toThrowError(SafeFetchError);
    try {
      validateOutboundUrl(url);
    } catch (e) {
      expect((e as SafeFetchError).reason).toBe(reason);
    }
  });

  it("rejects whitespace, backslashes and overlong URLs", () => {
    expect(() => validateOutboundUrl("http://exa mple.com")).toThrow(SafeFetchError);
    expect(() => validateOutboundUrl("http://example.com\\@evil")).toThrow(SafeFetchError);
    expect(() => validateOutboundUrl(`https://example.com/${"a".repeat(3000)}`)).toThrow(SafeFetchError);
    expect(() => validateOutboundUrl("not a url")).toThrow(SafeFetchError);
  });

  it("accepts a normal https URL", () => {
    expect(validateOutboundUrl("https://jobs.example.com/feed.xml").hostname).toBe("jobs.example.com");
  });
});

describe("resolveAndValidate / assertPublicUrl", () => {
  it("blocks when ANY resolved address is forbidden", async () => {
    await expectReason(resolveAndValidate("mixed.test", { resolver }), "blocked", /resolved_to_loopback/);
  });

  it("blocks a hostname that resolves to a private address at save time", async () => {
    await expectReason(assertPublicUrl("https://rebind.test/feed", { resolver }), "blocked", /resolved_to_private/);
  });

  it("reports DNS failures without leaking resolver details", async () => {
    await expectReason(assertPublicUrl("https://unknown.test/feed", { resolver }), "dns", "dns_failed");
  });

  it("accepts a host whose addresses are all public", async () => {
    const pub: Resolver = async () => [{ address: "93.184.216.34", family: 4 }];
    await expect(assertPublicUrl("https://jobs.example.com/rss", { resolver: pub })).resolves.toBeInstanceOf(URL);
  });
});

describe("safeFetch", () => {
  it("connects to the pinned, validated address and keeps the original Host header", async () => {
    const res = await safeFetch(`${base()}/feed`, { resolver, policy });
    expect(res.ok).toBe(true);
    expect(res.text()).toContain("<rss>");
    const last = seen.at(-1)!;
    expect(last.url).toBe("/feed");
    expect(last.host).toBe(`feed.test:${port}`);
  });

  it("resolves each hop exactly once (no second lookup between check and connect)", async () => {
    const counting = vi.fn(resolver);
    await safeFetch(`${base()}/redirect-ok`, { resolver: counting, policy });
    // two hops (redirect + target), one resolution each
    expect(counting).toHaveBeenCalledTimes(2);
  });

  it("follows a same-site redirect and records it", async () => {
    const res = await safeFetch(`${base()}/redirect-ok`, { resolver, policy });
    expect(res.status).toBe(200);
    expect(res.redirects).toEqual([`${base()}/feed`]);
  });

  it("re-validates redirect targets (cloud metadata IP)", async () => {
    await expectReason(safeFetch(`${base()}/redirect-metadata`, { resolver, policy }), "blocked", "link_local");
  });

  it("re-resolves redirect targets (hostname that resolves privately)", async () => {
    await expectReason(safeFetch(`${base()}/redirect-rebind`, { resolver, policy }), "blocked", /resolved_to_private/);
  });

  it("refuses redirects to non-http schemes", async () => {
    await expectReason(safeFetch(`${base()}/redirect-file`, { resolver, policy }), "blocked", "unsupported_scheme");
  });

  it("caps the number of redirects", async () => {
    await expectReason(safeFetch(`${base()}/loop`, { resolver, policy, maxRedirects: 3 }), "blocked", "too_many_redirects");
  });

  it("decompresses gzip bodies", async () => {
    const res = await safeFetch(`${base()}/gzip`, { resolver, policy });
    expect(res.text()).toBe("compressed feed");
  });

  it("rejects a declared Content-Length above the cap before reading", async () => {
    await expectReason(
      safeFetch(`${base()}/big-declared`, { resolver, policy, maxBytes: 1024 }),
      "too_large",
      "content_length_exceeds_limit"
    );
  });

  it("aborts a streamed body once it exceeds the cap", async () => {
    await expectReason(safeFetch(`${base()}/big-chunked`, { resolver, policy, maxBytes: 10_000 }), "too_large", "body_exceeds_limit");
  });

  it("applies the cap to the decompressed size (gzip bomb)", async () => {
    await expectReason(safeFetch(`${base()}/bomb`, { resolver, policy, maxBytes: 16 * 1024 }), "too_large", "body_exceeds_limit");
  });

  it("enforces the total deadline", async () => {
    await expectReason(safeFetch(`${base()}/slow`, { resolver, policy, timeoutMs: 300 }), "timeout");
  });

  it("returns non-2xx responses instead of throwing", async () => {
    const res = await safeFetch(`${base()}/missing`, { resolver, policy });
    expect(res.ok).toBe(false);
    expect(res.status).toBe(404);
  });

  it("blocks loopback with the default policy even when DNS says so", async () => {
    await expectReason(safeFetch(`${base()}/feed`, { resolver }), "blocked", /resolved_to_loopback/);
  });
});
