import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  // .claude/skills holds vendored third-party skills (design-taste-frontend scripts), not app code.
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts", ".claude/skills/**", ".claude/worktrees/**", ".taste-skill/**"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "warn",
    },
  },
];

export default config;
