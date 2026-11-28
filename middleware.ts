import NextAuth from "next-auth";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { authConfig } from "./auth.config";
import { rolesFor } from "./lib/auth-rules";

/** `auth` utilisé comme middleware en ligne (surcharge « middleware.ts inline » d'Auth.js) : renvoie la réponse, cookies de session compris */
const authMiddleware = NextAuth(authConfig).auth as unknown as (req: NextRequest, ev: NextFetchEvent) => Promise<Response | undefined>;

/** Nom d'un cookie de session Auth.js, fragments compris (authjs.session-token, .0, .1…), avec ou sans préfixe HTTPS */
const SESSION_COOKIE = /^(__Secure-)?authjs\.session-token(\.\d+)?$/;

/**
 * Cookies que cette réponse expire (valeur vide) : ce sont ceux d'une session JWT que Auth.js n'a pas pu lire.
 * Auth.js les prépare lui-même (`sessionStore.clean()`) mais n'envoie ces en-têtes que depuis le middleware ou une route :
 * l'appel `auth()` d'une page serveur les jette.
 */
function expiredSessionCookies(res: Response): Set<string> {
  const names = new Set<string>();
  for (const line of res.headers.getSetCookie()) {
    const [pair] = line.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0 && SESSION_COOKIE.test(pair.slice(0, eq)) && pair.slice(eq + 1) === "") names.add(pair.slice(0, eq));
  }
  return names;
}

/**
 * Middleware d'authentification.
 *  - Zones protégées : contrôle de rôle et redirection (inchangés, assurés par Auth.js).
 *  - Pages publiques (accueil, connexion, inscription…) : le middleware lit lui aussi la session, ce qui permet de transmettre
 *    au navigateur l'expiration d'un cookie JWT illisible (ancien secret, cookie tronqué…) dès la première visite.
 *    Le cookie est aussi retiré de la requête transmise à la page, qui ne tente donc pas de le relire : une seule erreur journalisée.
 * L'erreur JWTSessionError reste journalisée par Auth.js ; aucun secret ni protection de cookie n'est modifié.
 */
export default async function middleware(req: NextRequest, ev: NextFetchEvent) {
  const protectedPath = rolesFor(req.nextUrl.pathname) !== null;
  const reads = req.method === "GET" || req.method === "HEAD";
  const hasSession = req.cookies.getAll().some((c) => SESSION_COOKIE.test(c.name));
  // Page publique : rien à faire sans cookie de session, ni en POST (une action de connexion écrit elle-même son cookie).
  // Les pages publiques n'ajoutent donc aucun cookie à un visiteur sans session, comme avant.
  if (!protectedPath && (!reads || !hasSession)) return NextResponse.next();

  const res = await authMiddleware(req, ev);
  if (!res) return NextResponse.next();

  const expired = expiredSessionCookies(res);
  if (!protectedPath && expired.size === 0) return NextResponse.next(); // session valide : page publique inchangée
  if (protectedPath && (expired.size === 0 || res.headers.get("x-middleware-next") !== "1")) return res; // zone protégée : comportement d'Auth.js

  // Session illisible sur une page publique : on renvoie uniquement l'expiration du cookie (et de ses fragments)
  // et on le retire de la requête transmise à la page.
  const headers = new Headers(req.headers);
  const kept = (req.headers.get("cookie") ?? "").split(/;\s*/).filter((c) => c && !expired.has(c.split("=")[0]));
  if (kept.length > 0) headers.set("cookie", kept.join("; "));
  else headers.delete("cookie");
  const out = NextResponse.next({ request: { headers } });
  for (const line of res.headers.getSetCookie()) if (expired.has(line.split("=")[0])) out.headers.append("set-cookie", line);
  return out;
}

export const config = {
  // Pages et routes qui lisent la session. Exclus : ressources statiques, routes Auth.js elles-mêmes, sondes et tâches planifiées.
  matcher: ["/((?!_next/static|_next/image|api/auth|api/health|api/cron|api/webhooks|api/session-expiree|images/|icons/|sw\\.js|manifest\\.webmanifest|robots\\.txt|sitemap\\.xml|favicon).*)"],
};
