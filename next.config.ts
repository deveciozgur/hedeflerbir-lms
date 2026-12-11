import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Next.js injects inline bootstrap scripts and components set inline styles, so script/style need
 * 'unsafe-inline' until a nonce-based setup exists (dev also needs eval + websockets for Fast Refresh).
 * R2 serves avatars/submissions through presigned redirects; recordings may be any https video file and
 * YouTube/Vimeo links are embedded.
 */
const R2 = "https://*.r2.cloudflarestorage.com";
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${R2}`,
  "font-src 'self'",
  "media-src 'self' https:",
  `frame-src 'self' ${R2} https://www.youtube-nocookie.com https://player.vimeo.com`,
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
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
    return [{ source: "/:path*", headers: securityHeaders }];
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
