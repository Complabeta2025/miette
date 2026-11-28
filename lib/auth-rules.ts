/** Règles d'accès par rôle — pures, utilisées par le middleware et les tests */
export type AppRole = "BAKERY" | "COLLECTOR" | "ADMIN" | "PICKER";

export const ROLE_HOME: Record<AppRole, string> = {
  BAKERY: "/boulangerie",
  COLLECTOR: "/collecteur",
  ADMIN: "/admin",
  PICKER: "/paniers",
};

const PROTECTED: { prefix: string; roles: AppRole[] }[] = [
  { prefix: "/boulangerie", roles: ["BAKERY"] },
  { prefix: "/paniers", roles: ["PICKER", "COLLECTOR"] },
  { prefix: "/collecteur", roles: ["COLLECTOR"] },
  { prefix: "/admin", roles: ["ADMIN"] },
  { prefix: "/api/admin", roles: ["ADMIN"] },
  { prefix: "/api/collecteur", roles: ["COLLECTOR"] },
  { prefix: "/api/boulangerie", roles: ["BAKERY"] },
];

/** Rôles autorisés pour un chemin ; `null` = chemin public */
export function rolesFor(pathname: string): AppRole[] | null {
  const rule = PROTECTED.find((r) => pathname === r.prefix || pathname.startsWith(r.prefix + "/"));
  return rule ? rule.roles : null;
}

export function canAccess(pathname: string, role: AppRole | undefined | null): boolean {
  const roles = rolesFor(pathname);
  if (!roles) return true;
  return !!role && roles.includes(role);
}
