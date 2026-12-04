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
  // CV import (Milestone 2.2): pdf-parse drives pdfjs-dist, which loads its worker
  // (`pdf.worker.mjs`) from disk at runtime. If the bundler inlines these
  // packages the worker file is not emitted and every PDF fails to parse. Keeping
  // them external makes Next/Vercel load them from node_modules (and trace the
  // worker file into the serverless function).
  serverExternalPackages: ["pdf-parse", "pdfjs-dist"],
  // The worker is loaded through a dynamic relative import that file tracing
  // cannot see, so it must be listed explicitly or it is missing from the Vercel
  // function bundle. Only the routes that parse PDFs need it.
  outputFileTracingIncludes: {
    "/api/cv/import": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
    "/api/cv/import/[id]/retry": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
  },
  async headers() {
    return [
      {
        // Hashed build assets are immutable. Caching them lets the browser skip
        // re-downloading JS/CSS on every navigation (the main cause of a slow UI).
        source: "/_next/static/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // Everything else (pages and API responses that carry user data) stays
        // uncached. This block excludes static assets so the rule above is not
        // overridden: Next applies every matching header block to a request.
        source: "/((?!_next/static).*)",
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