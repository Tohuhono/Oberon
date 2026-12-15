// @ts-check

import { withTailwind } from "@oberoncms/plugin-tailwind/next"

// TODO bundle analyzer is not compatible with turbo
// import withBundleAnalyzer from "@next/bundle-analyzer"

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  typescript: {
    // !! WARN !!
    // Dangerously allow production builds to successfully complete even if
    // your project has type errors.
    // !! WARN !!
    ignoreBuildErrors: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "utfs.io",
        port: "",
        pathname: "/f/**",
      },
    ],
  },
}

// TODO bundle analyzer is not compatible with turbo
//withBundleAnalyzer({ enabled: process.env.ANALYZE === "true" })(nextConfig)

export default withTailwind({ css: "./app/app.css" })(nextConfig)
