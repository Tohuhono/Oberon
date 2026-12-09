import { defineConfig } from "oxfmt"

export default defineConfig({
  semi: false,
  trailingComma: "all",
  proseWrap: "always",
  ignorePatterns: ["*.d.ts", "*.gen.ts", "**/meta/**"],
  sortImports: true,
  sortTailwindcss: {
    stylesheet: "./packages/tohuhono/ui/tailwind.css",
    functions: ["cn", "cva"],
    preserveWhitespace: true,
  },
})
