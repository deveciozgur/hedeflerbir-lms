import { readdirSync } from "node:fs";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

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
  ...nextVitals,
  ...nextTypescript,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "warn",
      // eslint-plugin-react-hooks 7 (with eslint-config-next 16) adds React Compiler rules. The app doesn't use the
      // compiler, and these three flag patterns it relies on: state set in an effect after hydration (Radix header
      // widgets, stored player speed), `Date.now()` in server components, and react-hook-form's `watch()`.
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/purity": "off",
      "react-hooks/incompatible-library": "off",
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
