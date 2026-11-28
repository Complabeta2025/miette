import { BRAND } from "@/lib/brand";

/**
 * Modèles d'e-mails transactionnels en français, en HTML et en texte.
 * Aucun pixel ni lien de suivi : les liens pointent directement vers l'application.
 */
export type EmailKind =
  | "signup-received"
  | "signup-admin"
  | "account-activated"
  | "password-reset"
  | "reminder"
  | "route-change"
  | "correction-applied"
  | "issue-admin";

export interface Rendered {
  subject: string;
  text: string;
  html: string;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function layout(title: string, paragraphs: string[], cta?: { label: string; url: string }, footer?: string): { html: string; text: string } {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#4a4540">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const button = cta
    ? `<p style="margin:24px 0"><a href="${esc(cta.url)}" style="display:inline-block;background:#1c1a17;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:14px 26px;border-radius:999px">${esc(cta.label)}</a></p><p style="margin:0 0 16px;font-size:12px;color:#8a837a">Si le bouton ne fonctionne pas, copiez ce lien : ${esc(cta.url)}</p>`
    : "";
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head><body style="margin:0;background:#faf8f4;font-family:Inter,Arial,sans-serif"><div style="max-width:560px;margin:0 auto;padding:32px 24px"><p style="margin:0 0 28px;font-size:20px;font-weight:700;color:#1c1a17">${esc(BRAND.wordmark)}</p><h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;color:#1c1a17">${esc(title)}</h1>${body}${button}<p style="margin:32px 0 0;font-size:12px;line-height:1.5;color:#8a837a">${esc(footer ?? `${BRAND.name} · ${BRAND.description}`)}</p></div></body></html>`;
  const text = [`${title}`, "", ...paragraphs, ...(cta ? ["", `${cta.label} : ${cta.url}`] : []), "", footer ?? `${BRAND.name} · ${BRAND.description}`].join("\n");
  return { html, text };
}

type Data = Record<string, string>;

export function render(kind: EmailKind, d: Data): Rendered {
  switch (kind) {
    case "signup-received": {
      const subject = `${BRAND.name} : demande d’inscription reçue`;
      return { subject, ...layout("Votre demande est bien reçue", [`Bonjour ${d.contactName},`, `Nous avons bien reçu l’inscription de « ${d.bakeryName} ». Notre équipe vérifie votre adresse et votre créneau de passage, puis active votre compte.`, "Vous recevrez un e-mail dès que ce sera fait. Aucune action n’est nécessaire de votre côté."]) };
    }
    case "signup-admin": {
      const subject = `${BRAND.name} : nouvelle inscription à valider (${d.bakeryName})`;
      return { subject, ...layout("Une boulangerie demande à rejoindre le pilote", [`${d.bakeryName} (${d.postalCode} ${d.city})`, `Contact : ${d.contactName} · ${d.email}${d.phone ? ` · ${d.phone}` : ""}`], { label: "Voir et valider", url: d.url }) };
    }
    case "account-activated": {
      const subject = `${BRAND.name} : votre compte est activé`;
      return { subject, ...layout("Votre compte est activé", [`Bonjour ${d.contactName},`, `« ${d.bakeryName} » fait désormais partie de la tournée. Déclarez vos invendus avant ${d.cutoff} ; le collecteur passe entre ${d.windowStart} et ${d.windowEnd}.`], { label: "Me connecter", url: d.url }) };
    }
    case "password-reset": {
      const subject = `${BRAND.name} : nouveau mot de passe`;
      return { subject, ...layout("Choisissez un nouveau mot de passe", ["Vous (ou quelqu’un d’autre) avez demandé la réinitialisation de votre mot de passe.", "Ce lien est valable 1 heure et ne peut servir qu’une seule fois. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre mot de passe actuel reste valable."], { label: "Choisir un nouveau mot de passe", url: d.url }) };
    }
    case "reminder": {
      const subject = `${BRAND.name} : pensez à déclarer avant ${d.cutoff}`;
      return { subject, ...layout("Pensez à déclarer vos invendus", [`Vous n’avez pas encore déclaré aujourd’hui. Il vous reste jusqu’à ${d.cutoff}.`, "Un clic suffit, même s’il n’y a rien : « Rien à remettre aujourd’hui »."], { label: "Déclarer maintenant", url: d.url }) };
    }
    case "route-change": {
      const subject = `${BRAND.name} : ${d.title}`;
      return { subject, ...layout(d.title, [d.message, "Votre historique est à jour dans l’application."], { label: "Ouvrir mon espace", url: d.url }) };
    }
    case "correction-applied": {
      const subject = `${BRAND.name} : votre correction est appliquée`;
      return { subject, ...layout("Correction appliquée", [`L’administration a appliqué la correction de votre déclaration du ${d.day}.`, d.detail], { label: "Voir mon historique", url: d.url }) };
    }
    case "issue-admin": {
      const subject = `${BRAND.name} : signalement de ${d.bakeryName} (${d.type})`;
      return { subject, ...layout("Un signalement demande votre attention", [`${d.bakeryName} : ${d.type}`, d.message], { label: "Traiter", url: d.url }) };
    }
  }
}
