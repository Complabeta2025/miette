import { LegalPage, L } from "@/components/legal/legal-page";
import { legalValue } from "@/lib/legal";

export const metadata = { title: "Contact" };

export default function Page() {
  const mail = legalValue("contactEmail");
  return (
    <LegalPage title="Contact">
      <p>Une question, un incident de collecte, une demande concernant vos données ou la suppression d’une photo ? Écrivez-nous :</p>
      <p className="text-lg">{mail ? <a href={`mailto:${mail}`}>{mail}</a> : <L k="contactEmail" />}</p>
      <p>Pour un problème sur une collecte du jour, utilisez d’abord « Signaler un problème » dans votre espace : l’administration est prévenue immédiatement.</p>
      <p>Pour exercer vos droits sur vos données (accès, rectification, effacement, opposition), voir la page <a href="/confidentialite">Confidentialité</a>.</p>
    </LegalPage>
  );
}
