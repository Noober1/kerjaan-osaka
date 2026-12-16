import type { NextConfig } from "next";

const config: NextConfig = {
  // workspace packages are shipped as TS source
  transpilePackages: ["@osaka/linen", "@osaka/scraper"],
  // scraper needs a local Chrome via CDP; keep playwright out of the bundle
  serverExternalPackages: ["playwright-core"],
};

export default config;
