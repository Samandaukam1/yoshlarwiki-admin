import type { NextConfig } from "next";

// src/lib/config.ts dagi bilan bir xil (next.config boshqa modullarni import qilmasin).
const supabaseHost = new URL(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://olgrimictocmxhhwragu.supabase.co",
).hostname;

// Hamkor sahifasi (yoshlarwiki.uz/hamkor/<ism>) asosiy saytdan proksi qilinadi — JS/CSS
// fayllari o'sha domenda ham admin paneldan yuklansin (faqat production'da).
const productionHost =
  process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : undefined;
const userSiteHost = new URL(process.env.NEXT_PUBLIC_USER_SITE_URL || "https://yoshlarwiki.uz").hostname;

const nextConfig: NextConfig = {
  assetPrefix: productionHost ? `https://${productionHost}` : undefined,
  experimental: {
    // Hamkor formasi asosiy sayt domenidan yuboriladi.
    serverActions: {
      allowedOrigins: [userSiteHost, `www.${userSiteHost.replace(/^www\./, "")}`],
    },
  },
  images: {
    remotePatterns: supabaseHost
      ? [
          {
            protocol: "https",
            hostname: supabaseHost,
            pathname: "/storage/v1/object/public/**",
          },
        ]
      : [],
  },
  poweredByHeader: false,
  // Telegram post shabloni va shriftlar server funksiyalariga qo'shilsin (src/lib/post-image.tsx).
  outputFileTracingIncludes: {
    "/**": ["./src/assets/post/**/*"],
  },
  async headers() {
    return [
      {
        // Shrift va skriptlar asosiy sayt (hamkor sahifasi) domenidan ham yuklana olsin.
        source: "/_next/static/:path*",
        headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
      },
      {
        source: "/assets/:path*",
        headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
      },
      {
        // Admin panel qidiruv tizimlariga va tashqi freymlarga yopiq.
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
