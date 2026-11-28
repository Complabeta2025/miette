import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Sortie autonome pour l'image Docker (BUILD_STANDALONE=1 dans le Dockerfile)
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined,
  poweredByHeader: false,
  serverExternalPackages: ["@react-pdf/renderer"],
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
  },
  async headers() {
    const isProd = process.env.NODE_ENV === "production";
    const security = [
      // Caméra autorisée pour l'appli seule (jamais pour un site tiers intégré) ; micro, position, paiement interdits
      { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      // Force le HTTPS (la caméra n'est d'ailleurs disponible que sur une connexion sécurisée)
      ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
    ];
    const noindex = { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" };
    // Hors production (préproduction, recette) : aucune indexation ; en production : espaces privés jamais indexés
    const privateSpaces = ["/boulangerie/:path*", "/collecteur/:path*", "/admin/:path*", "/api/:path*", "/compte/:path*", "/reinitialiser/:path*"];
    return [
      { source: "/:path*", headers: [...security, ...(process.env.APP_ENV === "production" ? [] : [noindex])] },
      ...privateSpaces.map((source) => ({ source, headers: [noindex] })),
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
