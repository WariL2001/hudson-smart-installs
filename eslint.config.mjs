import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  // Boundary between the public site and the staff portal (design/PORTAL_PLAN.md section 5).
  // Public code must not pull Supabase or portal code into public bundles...
  {
    files: ["**/*.{js,jsx,mjs,ts,tsx}"],
    // proxy.ts runs only on /portal (its matcher) and will use @supabase/ssr in step 4.
    ignores: ["app/(portal)/**", "proxy.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          { group: ["@supabase/*"], message: "Supabase is portal-only: import it under app/(portal)/." },
          { group: ["**/(portal)/**", "**/(portal)"], message: "Public code must not import portal code." },
        ],
      }],
    },
  },
  // ...and the portal must not pull in the public site's motion stack.
  {
    files: ["app/(portal)/**/*.{js,jsx,mjs,ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          { group: ["**/components/motion/**", "**/components/motion"], message: "The portal does not use the public site's motion code." },
          { group: ["gsap", "gsap/*", "@gsap/*", "lenis", "lenis/*"], message: "The portal does not use GSAP or Lenis." },
        ],
      }],
    },
  },
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
    ],
  },
];

export default eslintConfig;
