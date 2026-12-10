import type { NextConfig } from "next"

// Static export: the site is plain HTML/CSS/JS served by nginx.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
}

export default nextConfig
