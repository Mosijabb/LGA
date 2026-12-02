import type { NextConfig } from "next";

/**
 * Next.js configuration.
 *
 * Deliberately small. The one thing enabled everywhere is a baseline set of
 * security headers. They are conservative on purpose: a strict CSP that breaks
 * a fork's own app is worse than no CSP. If an application adds a third-party
 * script/chart/analytics SDK, relax or nonce the policy there rather than here.
 */
const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Prevent the app from being framed/embedded (clickjacking). If the
          // template is ever embedded in an iframe, replace with a per-route
          // `frame-ancestors` policy rather than removing this header.
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Share only the origin on cross-origin requests so internal paths
          // and query strings do not leak to third parties.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Disable permission features the template does not use.
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          // Do not let intermediaries cache responses that carry request ids
          // or user data. Route handlers opt into their own cache headers.
          { key: "Cache-Control", value: "no-store" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains; preload",
          },
        ],
      },
    ];
  },
};

export default nextConfig;