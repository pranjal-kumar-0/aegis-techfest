import path from "node:path";
import type { NextConfig } from "next";

const API = process.env.AEGIS_API ?? "http://localhost:4000";

const base = [
  { key: "x-content-type-options", value: "nosniff" },
  { key: "referrer-policy", value: "strict-origin-when-cross-origin" },
];

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: "standalone",
  outputFileTracingRoot: path.join(__dirname, ".."),
  // one origin for the browser: /api/* is proxied to the TS backend
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API}/api/:path*` }];
  },
  async redirects() {
    return [
      { source: "/replay/:path*", destination: "/", permanent: false },
      { source: "/lab", destination: "/", permanent: false },
    ];
  },
  async headers() {
    return [
      { source: "/((?!ppt).*)", headers: [...base, { key: "x-frame-options", value: "SAMEORIGIN" }] },
      { source: "/ppt", headers: base },
    ];
  },
};

export default config;
