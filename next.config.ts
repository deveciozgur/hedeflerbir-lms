import type { NextConfig } from "next";
import { securityHeaderRules } from "./src/lib/security-headers";

const isDev = process.env.NODE_ENV !== "production";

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
    return securityHeaderRules(isDev);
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
