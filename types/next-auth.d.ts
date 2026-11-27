import type { AppRole } from "@/lib/auth-rules";

declare module "next-auth" {
  interface User {
    role: AppRole;
    bakeryId?: string | null;
    collectorId?: string | null;
  }
  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      role: AppRole;
      bakeryId: string | null;
      collectorId: string | null;
    };
  }
}
