import type { NextConfig } from "next";

// The API (Express) is a separate process. In development the site proxies /api/* to it, so the browser sees one
// origin as it will in production, where nginx routes /api to the API (PLAN §3).
const API_ORIGIN = process.env.API_ORIGIN || "http://localhost:4100";

const nextConfig: NextConfig = {
  // the chat socket: in development straight to the API (the /api proxy does not carry WebSocket upgrades);
  // in production empty, so the page uses its own origin (nginx routes /api/v1/ws to the API)
  env: {
    NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL
      ?? (process.env.NODE_ENV === "production" ? "" : `${API_ORIGIN.replace(/^http/, "ws")}/api/v1/ws`),
  },
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // the profile used to live at /me
  async redirects() {
    return [{ source: "/me/:path*", destination: "/profile/:path*", permanent: true }];
  },
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API_ORIGIN}/api/:path*` },
      // listing pictures: nginx serves them in production; the API does in development
      { source: "/files/:path*", destination: `${API_ORIGIN}/files/:path*` },
    ];
  },
};

export default nextConfig;
