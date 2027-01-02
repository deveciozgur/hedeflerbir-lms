import type { NextConfig } from "next";
import { contentSecurityPolicy } from "./src/lib/csp";

const isDev = process.env.NODE_ENV !== "production";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Default build runs with `next start` (Hostinger, most Node hosts). Docker/self-contained
  // deploys set NEXT_OUTPUT=standalone and run `node .next/standalone/server.js`.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  serverExternalPackages: ["@react-pdf/renderer", "exceljs"],
  // PDF exports embed Geist (Turkish glyphs) from node_modules at runtime — make sure standalone ships it.
  // pdfkit also opens Helvetica for every new document through a createRequire() the tracer can't follow;
  // without its standard-fonts folder (Hostinger ships traced files only) every PDF render fails.
  outputFileTracingIncludes: {
    "/api/admin/exports": [
      "./node_modules/geist/dist/fonts/geist-sans/Geist-Regular.ttf",
      "./node_modules/geist/dist/fonts/geist-sans/Geist-SemiBold.ttf",
      "./node_modules/pdfkit/js/standard-fonts/**/*",
    ],
    "/api/certificates/[code]": [
      "./node_modules/geist/dist/fonts/geist-sans/Geist-Regular.ttf",
      "./node_modules/geist/dist/fonts/geist-sans/Geist-SemiBold.ttf",
      "./node_modules/pdfkit/js/standard-fonts/**/*",
      "./public/logo.png",
    ],
    // Not imported by the route: listed so the standalone bundle Hostinger publishes contains it
    // for hPanel's hourly "Node.js" cron job (`scripts/cron.js`).
    "/api/cron": ["./scripts/cron.js"],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "radix-ui", "motion"],
    // Assignment uploads go through server actions (20 MB file limit + multipart overhead).
    serverActions: { bodySizeLimit: "21mb" },
    // Shared hosting (Hostinger/CloudLinux) caps processes per account: the default one-worker-per-CPU
    // static generation fails with "spawn EAGAIN". A single build worker stays under the limit.
    cpus: Number(process.env.NEXT_BUILD_CPUS) || 1,
    webpackBuildWorker: false,
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**.r2.cloudflarestorage.com" }],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Pages get a nonce-based CSP per request from the proxy (src/lib/csp.ts); route handlers serve
      // JSON, files and PDFs and keep the policy without a nonce.
      { source: "/api/:path*", headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy({ dev: isDev }) }] },
      // The grading desk shows a submitted PDF in a frame on our own page; everything else stays unframeable.
      // A later rule wins over an earlier one with the same header.
      {
        source: "/api/files/submissions/:submissionId",
        has: [{ type: "query", key: "inline", value: "1" }],
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: contentSecurityPolicy({ dev: isDev, frameable: true }) },
        ],
      },
    ];
  },
  // Retired routes; old links and bookmarks keep working (permanent: false so they can come back).
  async redirects() {
    return [
      // "Programlar" was removed: the bootcamp is one programme and trainings are managed directly.
      { source: "/admin/courses/:path*", destination: "/admin/trainings", permanent: false },
      // "Veri Dışa Aktarma" became part of Raporlar.
      { source: "/admin/exports", destination: "/admin/reports", permanent: false },
      // Mentor calendars are admin-only; old links land on the mentor cards.
      { source: "/mentors/:mentorId", destination: "/mentors", permanent: false },
    ];
  },
};

export default nextConfig;
