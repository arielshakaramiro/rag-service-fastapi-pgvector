import type { NextConfig } from "next";

// On Vercel, vercel.json routes /api/* to the FastAPI service before Next.js sees it.
// Locally, proxy those requests to uvicorn.
const config: NextConfig = {
  async rewrites() {
    if (process.env.VERCEL) return [];
    const api = process.env.API_URL ?? "http://127.0.0.1:8000";
    return [{ source: "/api/:path*", destination: `${api}/api/:path*` }];
  },
};

export default config;
