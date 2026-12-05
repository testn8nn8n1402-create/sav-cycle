import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Les images d'aperçu des liens lisent la police depuis assets/fonts : on l'embarque avec ces routes.
  outputFileTracingIncludes: {
    "/og/**": ["./assets/fonts/**/*"],
  },
  // Les données locales (.data/, mode sans base) ne doivent jamais partir avec le site.
  outputFileTracingExcludes: {
    "/**": ["./.data/**/*"],
  },
};

export default nextConfig;
