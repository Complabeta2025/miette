import { LegalPage, L } from "@/components/legal/legal-page";

export const metadata = { title: "Mentions légales" };

export default function Page() {
  return (
    <LegalPage title="Mentions légales">
      <h2>Éditeur du service</h2>
      <p>
        <L k="publisherName" />, <L k="publisherForm" />.<br />
        Siège : <L k="publisherAddress" />.<br />
        Immatriculation : <L k="registration" />.<br />
        TVA : {process.env.LEGAL_VAT?.trim() || "non communiquée"}.
      </p>
      <p>Directeur de la publication : <L k="director" />.</p>
      <h2>Contact</h2>
      <p>Par e-mail : <L k="contactEmail" />{process.env.LEGAL_CONTACT_PHONE ? <> · par téléphone : {process.env.LEGAL_CONTACT_PHONE}</> : null}. Voir aussi la page <a href="/contact">Contact</a>.</p>
      <h2>Hébergement</h2>
      <p><L k="hostName" />, <L k="hostAddress" />.</p>
      <h2>Propriété intellectuelle</h2>
      <p>
        Le nom « Loopain », le logo et les textes sont la propriété de l’éditeur. Les visuels de produits présentés dans l’application sont des images générées par un outil d’intelligence artificielle, à titre d’illustration : ils ne montrent pas les produits réels des boulangeries.
      </p>
      <p>Les fonds de carte affichés aux collecteurs et à l’administration sont fournis par © les contributeurs d’<a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>.</p>
    </LegalPage>
  );
}
