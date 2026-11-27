import type { Metadata, Viewport } from "next";
import "./globals.css";
import { RegisterServiceWorker } from "@/components/pwa";

export const metadata: Metadata = {
  title: { default: "Miette — collecte des invendus", template: "%s · Miette" },
  description: "Collecte mutualisée des invendus de boulangerie",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Miette", statusBarStyle: "default" },
  icons: { icon: "/icons/icon.svg", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#9a5512",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className="min-h-dvh antialiased">
        <RegisterServiceWorker />
        {children}
      </body>
    </html>
  );
}
