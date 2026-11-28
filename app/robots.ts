import type { MetadataRoute } from "next";
import { appEnv } from "@/lib/legal";

const base = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Seules les pages publiques utiles sont indexables, et uniquement en production */
export default function robots(): MetadataRoute.Robots {
  if (appEnv() !== "production") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: ["/connexion", "/inscription", "/cgu", "/confidentialite", "/cookies", "/mentions-legales", "/contact"], disallow: ["/boulangerie", "/collecteur", "/admin", "/api", "/compte", "/reinitialiser", "/hors-ligne"] },
    sitemap: `${base()}/sitemap.xml`,
  };
}
