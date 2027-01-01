import type { NextConfig } from "next";

const apiUrl = process.env.API_URL;
if (!apiUrl) throw new Error("API_URL is not set. Copy web/.env.example to web/.env.local.");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  redirects: async () => [
    { source: "/workspaces/:path*", destination: "/organizations/:path*", permanent: true },
  ],
  // The browser only ever talks to our own address, so sign-in cookies stay
  // first-party and the API needs no cross-site setup.
  rewrites: async () => [{ source: "/api/:path*", destination: `${apiUrl}/:path*` }],
  headers: async () => [
    // Their names change with their version, so they never have to be asked for again.
    { source: "/flinch/:file*.onnx", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "DENY" },
      ],
    },
  ],
};

export default nextConfig;
