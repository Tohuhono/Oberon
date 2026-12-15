---
"@oberoncms/plugin-tailwind": minor
---

Replace `@tailwindcss/node` runtime filesystem resolution with pure-JS `tailwindcss` compilation and
build-time `app.css` bundling (`withTailwind` for Next.js Turbopack, `oberonTailwind` for Vite, and
`createTailwindPlugin({ css })` replacing the zero-config `plugin` export).
