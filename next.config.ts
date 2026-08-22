import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The container runs `node server.js` from `.next/standalone`, which carries
  // only the modules the app traced. A droplet with 957 MB of memory and no
  // swap cannot run `next build`, so the image is built on a laptop and pulled.
  output: "standalone",
};

export default nextConfig;
