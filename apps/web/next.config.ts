import { resolve } from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  // self-contained server in .next/standalone (see scripts/package.ts)
  output: "standalone",
  // monorepo: trace deps from the repo root so workspace packages are copied
  outputFileTracingRoot: resolve(import.meta.dirname, "../.."),
  // workspace packages are shipped as TS source
  outputFileTracingExcludes: { "*": ["apps/web/dist/**", "apps/web/data/**", "**/*.db"] },
  transpilePackages: ["@osaka/linen", "@osaka/scraper"],
  // scraper needs a local Chrome via CDP; keep playwright out of the bundle
  serverExternalPackages: ["playwright-core"],
};

export default config;
