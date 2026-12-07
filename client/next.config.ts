import type { NextConfig } from "next";
import path from "path";

// Where the FastAPI server lives. The browser only ever talks to this Next
// origin; everything under /api is proxied here.
const API_ORIGIN = process.env.API_ORIGIN ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.join(__dirname),
  },
  async rewrites() {
    return {
      // afterFiles: a real route handler under app/api/* would win, the rest
      // of /api goes to FastAPI. Keep app/api free of auth handlers.
      afterFiles: [{ source: "/api/:path*", destination: `${API_ORIGIN}/api/:path*` }],
    };
  },
};

export default nextConfig;
