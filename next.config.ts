import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: "standalone",
  // The dev server only serves its scripts to these hosts besides localhost.
  allowedDevOrigins: ["127.0.0.1", "2rg6sxhs-3400.eun1.devtunnels.ms"],
  // The indicator would sit on top of the chat bubble.
  devIndicators: false,
  // Messages are read from disk per request, so tracing cannot see them.
  outputFileTracingIncludes: { "/**": ["./messages/**/*"] },
};

export default withNextIntl(config);
