import type { MetadataRoute } from "next";
import { appEnv, legalPagesVisible } from "@/lib/legal";

const base = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

export default function sitemap(): MetadataRoute.Sitemap {
  if (appEnv() !== "production") return [];
  const pages = ["/connexion", "/inscription", ...(legalPagesVisible() ? ["/cgu", "/confidentialite", "/cookies", "/mentions-legales", "/contact"] : [])];
  return pages.map((p) => ({ url: `${base()}${p}` }));
}
