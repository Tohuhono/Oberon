import path from "node:path"

import type { NextConfig } from "next"

function applyTailwindConfig(nextConfig: NextConfig, cssPath: string): NextConfig {
  return {
    ...nextConfig,
    turbopack: {
      ...nextConfig.turbopack,
      rules: {
        ...nextConfig.turbopack?.rules,
        "*.oberon-tailwind.js": {
          condition: { any: ["foreign", { not: "foreign" }] },
          loaders: [
            {
              loader: "@oberoncms/plugin-tailwind/loader",
              options: { css: cssPath },
            },
          ],
          as: "*.js",
        },
      },
    },
  }
}

export function withTailwind({ css }: { css: string }) {
  const resolvedCss = path.resolve(css)

  return function wrapNextConfig(
    nextConfig:
      | NextConfig
      | ((phase: string, context: unknown) => NextConfig | Promise<NextConfig>),
  ) {
    if (typeof nextConfig === "function") {
      return async (phase: string, context: unknown) =>
        applyTailwindConfig(await nextConfig(phase, context), resolvedCss)
    }

    return applyTailwindConfig(nextConfig, resolvedCss)
  }
}
