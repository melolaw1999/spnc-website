import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: { "/abacus/[[...asset]]": ["./abacus-shell/**/*"] },
  devIndicators: false,
  compress: true,
  images: { formats: ["image/avif", "image/webp"] },
  experimental: { optimizePackageImports: ["lucide-react"] },
  async redirects() {
    return [
      { source: "/products/on-hydro-whey", destination: "/products/on-platinum-hydrowhey", permanent: true },
      { source: "/products/on-creatine-glutamine", destination: "/products/on-micronized-creatine", permanent: true },
    ];
  },
  async headers() {
    return [{ source: "/(.*)", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ] }, {
      // 黑算盘提供独立且更严格的 CSP，API 也保留各自的响应策略。
      source: "/:path((?!abacus(?:/|$)|api(?:/|$)).*)",
      headers: [
        { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'" },
        { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
      ],
    }];
  },
};

export default nextConfig;
