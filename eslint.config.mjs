import { FlatCompat } from "@eslint/eslintrc";
import path from "node:path";
import { fileURLToPath } from "node:url";

const compat = new FlatCompat({ baseDirectory: path.dirname(fileURLToPath(import.meta.url)) });

const config = [
  { linterOptions: { reportUnusedDisableDirectives: "off" } },
  { ignores: ["postcss.config.mjs", ".tmp-shots/**", ".next/**", "node_modules/**", "uploads/**", "test-results/**", "public/sw.js", "next-env.d.ts"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true }],
      // Les <img> d'illustration sont volontaires (assiettes animées, images déjà optimisées)
      "@next/next/no-img-element": "off",
    },
  },
];

export default config;
