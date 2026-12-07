// ---------------------------------------------------------------------------
// SSRF-hardened outbound HTTP for user-supplied URLs (RSS/custom feeds)
// ---------------------------------------------------------------------------
// Modelled on Atelier's backend/app/services/safe_http.py. Defense in depth,
// applied to the first request AND every redirect hop:
//
// 1. URL validation (`validateOutboundUrl`): http/https only, no userinfo, no
//    whitespace/control characters/backslashes, length cap. The WHATWG parser
//    canonicalises numeric hosts (2130706433, 0x7f.1 -> 127.0.0.1) and the
//    parsed hostname is the only value ever handed to the socket layer, so
//    there is no parser differential. IP-literal hosts must pass `ipBlockReason`.
// 2. Resolve-and-pin: the hostname is resolved once with `dns.lookup(all)`,
//    EVERY address is validated (one private A/AAAA record blocks the whole
//    request; an attacker controls the record set), and the socket connects to
//    one of those already-validated addresses through a custom `lookup`
//    function. Host header, TLS SNI and certificate verification still use the
//    original hostname. There is no second DNS query between check and
//    connect, so DNS rebinding cannot steer the connection.
// 3. Manual redirects: each Location is resolved against the current URL,
//    re-validated and re-resolved/pinned; the hop count is capped.
// 4. Resource limits: a declared Content-Length above the cap is rejected
//    before reading; the decoded (decompressed) body is counted and the
//    download aborted once it exceeds the cap; a DNS timeout, an idle socket
//    timeout and a total wall-clock deadline for the whole fetch.
// 5. No proxy and no connection reuse: a fresh agent per request (Node's
//    env-proxy support only applies to agents created with `proxyEnv`), so
//    HTTP(S)_PROXY cannot route around the pinned connection.
//
// Implemented with node:http/https (zero dependencies): their `lookup` option
// is the narrowest seam where "hostname -> socket address" happens.
import "server-only";

import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import zlib from "node:zlib";
import type { Readable } from "node:stream";

import { ipBlockReason, ipFamily } from "./ip-policy";

export type SafeFetchErrorKind = "blocked" | "dns" | "timeout" | "too_large" | "network" | "malformed";

/** A safe-fetch failure. `reason` is a short machine code; `message` is user-safe. */
export class SafeFetchError extends Error {
  constructor(
    readonly kind: SafeFetchErrorKind,
    readonly reason: string,
    message: string
  ) {
    super(message);
    this.name = "SafeFetchError";
  }
}

export interface ResolvedAddress {
  address: string;
  family: 4 | 6;
}

/** Resolve a hostname to every address (A and AAAA). Injectable for tests. */
export type Resolver = (hostname: string) => Promise<ResolvedAddress[]>;

export const systemResolver: Resolver = async (hostname) => {
  const results = await dns.promises.lookup(hostname, { all: true, verbatim: true });
  return results.map((r) => ({ address: r.address, family: r.family === 6 ? 6 : 4 }));
};

export const MAX_URL_LENGTH = 2048;
export const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
export const DEFAULT_MAX_REDIRECTS = 5;
export const DEFAULT_TIMEOUT_MS = 20_000;

const FORBIDDEN_URL_CHARS = /[\u0000- \u007f\\]/;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

function blocked(reason: string, message = "This URL points to a private or reserved network address and cannot be used."): SafeFetchError {
  return new SafeFetchError("blocked", reason, message);
}

/** Hostname without IPv6 brackets or a trailing dot. */
function bareHostname(url: URL): string {
  let host = url.hostname;
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  return host.replace(/\.$/, "").toLowerCase();
}

/**
 * Validate an outbound URL statically (no DNS). Returns the parsed URL or
 * throws a `SafeFetchError` of kind "blocked"/"malformed".
 */
export function validateOutboundUrl(
  raw: string,
  policy: (ip: string) => string | null = ipBlockReason
): URL {
  if (typeof raw !== "string" || raw.length === 0) {
    throw new SafeFetchError("malformed", "empty_url", "A URL is required.");
  }
  if (raw.length > MAX_URL_LENGTH) {
    throw new SafeFetchError("malformed", "url_too_long", "The URL is too long.");
  }
  if (FORBIDDEN_URL_CHARS.test(raw)) {
    throw new SafeFetchError("malformed", "forbidden_characters", "The URL contains spaces, control characters or backslashes.");
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SafeFetchError("malformed", "malformed_url", "The URL is not valid.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw blocked("unsupported_scheme", "Only http and https URLs are supported.");
  }
  if (url.username || url.password) {
    throw blocked("credentials_in_url", "URLs with embedded credentials are not allowed.");
  }
  const host = bareHostname(url);
  if (!host) throw new SafeFetchError("malformed", "missing_host", "The URL has no host.");
  if (ipFamily(host) !== 0) {
    const reason = policy(host);
    if (reason) throw blocked(reason);
  }
  return url;
}

/**
 * Resolve a hostname once and validate every address. Any forbidden address
 * blocks the request: we never silently pick the "good" record.
 */
export async function resolveAndValidate(
  hostname: string,
  options: { resolver?: Resolver; policy?: (ip: string) => string | null; timeoutMs?: number } = {}
): Promise<ResolvedAddress[]> {
  const policy = options.policy ?? ipBlockReason;
  const family = ipFamily(hostname);
  let addresses: ResolvedAddress[];
  if (family !== 0) {
    addresses = [{ address: hostname, family }];
  } else {
    const resolver = options.resolver ?? systemResolver;
    const timeoutMs = options.timeoutMs ?? 5_000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      addresses = await Promise.race([
        resolver(hostname),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new SafeFetchError("timeout", "dns_timeout", "The host name could not be resolved in time.")),
            timeoutMs
          );
        }),
      ]);
    } catch (error) {
      if (error instanceof SafeFetchError) throw error;
      throw new SafeFetchError("dns", "dns_failed", "The host name could not be resolved.");
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  if (addresses.length === 0) {
    throw new SafeFetchError("dns", "dns_no_addresses", "The host name could not be resolved.");
  }
  for (const entry of addresses) {
    const reason = policy(entry.address);
    if (reason) throw blocked(`resolved_to_${reason}`);
  }
  return addresses;
}

/**
 * Save-time check for a user-supplied URL: static validation plus a DNS
 * resolution check. The fetch itself re-checks (and pins) at request time, so
 * a host that later changes its records is still refused.
 */
export async function assertPublicUrl(
  raw: string,
  options: { resolver?: Resolver; policy?: (ip: string) => string | null } = {}
): Promise<URL> {
  const url = validateOutboundUrl(raw, options.policy);
  await resolveAndValidate(bareHostname(url), options);
  return url;
}

/** A `net` lookup function that only ever returns the pre-validated addresses. */
function pinnedLookup(addresses: ResolvedAddress[]): LookupFunction {
  return ((_hostname: string, options: dns.LookupOptions, callback: (...args: unknown[]) => void) => {
    const wanted = typeof options === "object" && options?.family ? options.family : 0;
    const candidates = addresses.filter((a) => wanted === 0 || a.family === wanted);
    const list = candidates.length > 0 ? candidates : addresses;
    if (typeof options === "object" && options?.all) {
      callback(null, list.map((a) => ({ address: a.address, family: a.family })));
    } else {
      callback(null, list[0]!.address, list[0]!.family);
    }
  }) as LookupFunction;
}

export interface SafeFetchOptions {
  headers?: Record<string, string>;
  maxBytes?: number;
  maxRedirects?: number;
  /** Total wall-clock deadline for DNS, redirects and the body. */
  timeoutMs?: number;
  resolver?: Resolver;
  /** IP policy; tests may relax it for a local server. Defaults to `ipBlockReason`. */
  policy?: (ip: string) => string | null;
}

export interface SafeResponse {
  url: string;
  status: number;
  ok: boolean;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
  redirects: string[];
  text(): string;
}

interface HopResult {
  status: number;
  headers: http.IncomingHttpHeaders;
  location?: string;
  body?: Buffer;
}

function decodedStream(res: http.IncomingMessage): Readable {
  const encoding = String(res.headers["content-encoding"] ?? "").toLowerCase().trim();
  if (encoding === "gzip" || encoding === "x-gzip") return res.pipe(zlib.createGunzip());
  if (encoding === "deflate") return res.pipe(zlib.createInflate());
  if (encoding === "br") return res.pipe(zlib.createBrotliDecompress());
  return res;
}

function requestOnce(
  url: URL,
  addresses: ResolvedAddress[],
  options: { headers: Record<string, string>; maxBytes: number; signal: AbortSignal }
): Promise<HopResult> {
  const isHttps = url.protocol === "https:";
  const transport = isHttps ? https : http;
  // A fresh agent per request: no pooled sockets to another pinned address,
  // and no environment proxy.
  const agent = isHttps ? new https.Agent({ keepAlive: false }) : new http.Agent({ keepAlive: false });

  return new Promise<HopResult>((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      agent.destroy();
      fn();
    };

    const req = transport.request(
      {
        protocol: url.protocol,
        hostname: bareHostname(url),
        port: url.port || (isHttps ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers: { "Accept-Encoding": "gzip, deflate, br", ...options.headers, Host: url.host },
        agent,
        lookup: pinnedLookup(addresses),
        signal: options.signal,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (REDIRECT_STATUSES.has(status) && res.headers.location) {
          res.resume();
          finish(() => resolve({ status, headers: res.headers, location: String(res.headers.location) }));
          return;
        }

        const declared = res.headers["content-length"];
        if (declared !== undefined) {
          const n = Number(declared);
          if (!Number.isFinite(n) || n < 0) {
            res.destroy();
            finish(() => reject(new SafeFetchError("malformed", "invalid_content_length", "The server sent an invalid response.")));
            return;
          }
          if (n > options.maxBytes) {
            res.destroy();
            finish(() => reject(new SafeFetchError("too_large", "content_length_exceeds_limit", "The response is too large.")));
            return;
          }
        }

        const chunks: Buffer[] = [];
        let total = 0;
        const stream = decodedStream(res);
        stream.on("data", (chunk: Buffer) => {
          total += chunk.length;
          if (total > options.maxBytes) {
            res.destroy();
            stream.destroy();
            finish(() => reject(new SafeFetchError("too_large", "body_exceeds_limit", "The response is too large.")));
            return;
          }
          chunks.push(chunk);
        });
        stream.on("end", () => finish(() => resolve({ status, headers: res.headers, body: Buffer.concat(chunks) })));
        stream.on("error", () =>
          finish(() => reject(new SafeFetchError("network", "body_error", "The response could not be read.")))
        );
        res.on("error", () =>
          finish(() => reject(new SafeFetchError("network", "body_error", "The response could not be read.")))
        );
      }
    );

    req.on("error", (error: NodeJS.ErrnoException) => {
      if (options.signal.aborted) {
        finish(() => reject(new SafeFetchError("timeout", "total_timeout", "The request timed out.")));
        return;
      }
      finish(() => reject(new SafeFetchError("network", error.code ?? "network_error", "The server could not be reached.")));
    });
    req.end();
  });
}

/**
 * GET a user-supplied URL with SSRF protection on every hop. Non-2xx final
 * responses are returned (check `ok`), not thrown.
 */
export async function safeFetch(rawUrl: string, options: SafeFetchOptions = {}): Promise<SafeResponse> {
  const policy = options.policy ?? ipBlockReason;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const headers = options.headers ?? {};

  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), timeoutMs);
  const redirects: string[] = [];

  const withDeadline = <T>(promise: Promise<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const onAbort = () => reject(new SafeFetchError("timeout", "total_timeout", "The request timed out."));
      if (controller.signal.aborted) return onAbort();
      controller.signal.addEventListener("abort", onAbort, { once: true });
      promise.then(resolve, reject).finally(() => controller.signal.removeEventListener("abort", onAbort));
    });

  try {
    let current = validateOutboundUrl(rawUrl, policy);
    for (let hop = 0; ; hop++) {
      const addresses = await withDeadline(
        resolveAndValidate(bareHostname(current), {
          resolver: options.resolver,
          policy,
          timeoutMs: Math.min(5_000, timeoutMs),
        })
      );
      const result = await withDeadline(
        requestOnce(current, addresses, { headers, maxBytes, signal: controller.signal })
      );

      if (result.location !== undefined) {
        if (hop >= maxRedirects) {
          throw blocked("too_many_redirects", "The URL redirected too many times.");
        }
        let target: URL;
        try {
          target = new URL(result.location, current);
        } catch {
          throw new SafeFetchError("malformed", "bad_redirect", "The server sent an invalid redirect.");
        }
        current = validateOutboundUrl(target.toString(), policy);
        redirects.push(current.toString());
        continue;
      }

      const body = result.body ?? Buffer.alloc(0);
      return {
        url: current.toString(),
        status: result.status,
        ok: result.status >= 200 && result.status < 300,
        headers: result.headers,
        body,
        redirects,
        text: () => body.toString("utf8"),
      };
    }
  } finally {
    clearTimeout(deadline);
  }
}
