import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page depends on the signed-in session, so the app renders on request
  // and does not use Cache Components.
  poweredByHeader: false,
  // The map worker is read from node_modules at request time (src/app/maplibre-worker).
  outputFileTracingIncludes: {
    "/maplibre-worker": ["./node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs"],
  },
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
