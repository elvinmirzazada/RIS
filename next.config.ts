import type { NextConfig } from "next";

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  { key: "X-Frame-Options", value: "DENY" },
];

const nextConfig: NextConfig = {
  // The Docker image runs the standalone server; Vercel builds its own function output and must not get it.
  output: process.env.VERCEL ? undefined : "standalone",
  poweredByHeader: false,
  // Set by `pnpm dev:lan` so a phone or tablet on the network can load the dev scripts.
  allowedDevOrigins: process.env.DEV_LAN_HOST ? [process.env.DEV_LAN_HOST] : undefined,
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
  // Not sent by `next dev`, so local http development is unaffected.
  async headers() {
    return process.env.NODE_ENV === "production" ? [{ source: "/:path*", headers: securityHeaders }] : [];
  },
  // Read at run time by the catalog template download, so it has to be packed with that function.
  outputFileTracingIncludes: { "/admin/catalog-template": ["./samples/catalog-example.csv"] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
