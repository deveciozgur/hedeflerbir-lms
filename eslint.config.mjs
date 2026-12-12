import { readdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

// Bounded contexts under src/modules. Zones use plain directories: eslint-plugin-import's glob zones don't match
// Windows paths.
const modules = readdirSync(new URL("./src/modules", import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);
const outsideDomain = [
  ...modules.flatMap((name) => [`./src/modules/${name}/application`, `./src/modules/${name}/ui`]),
  "./src/server",
  "./src/app",
  "./src/components",
];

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
  // domain/ is framework-free business rules: no application/ui layer, no server ports, no Next.js, React or Prisma.
  {
    files: ["src/modules/*/domain/**"],
    rules: {
      "import/no-restricted-paths": [
        "error",
        {
          zones: modules.map((name) => ({
            target: `./src/modules/${name}/domain`,
            from: outsideDomain,
            message: "domain/ stays framework-free: pass values in from application/ instead.",
          })),
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["next", "next/*", "next-auth", "next-auth/*", "react", "react/*", "react-dom", "react-dom/*", "@prisma/client", "@prisma/client/*", "server-only"],
              message: "domain/ stays framework-free: no Next.js, React, Prisma or server-only imports.",
            },
          ],
        },
      ],
    },
  },
];

export default config;
