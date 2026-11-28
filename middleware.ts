import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

export default NextAuth(authConfig).auth;

export const config = {
  matcher: ["/paniers/:path*", "/boulangerie/:path*", "/collecteur/:path*", "/admin/:path*", "/api/admin/:path*", "/api/collecteur/:path*", "/api/boulangerie/:path*"],
};
