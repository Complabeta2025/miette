import { LegalPage, L } from "@/components/legal/legal-page";

export const metadata = { title: "Confidentialité" };

export default function Page() {
  return (
    <LegalPage title="Politique de confidentialité">
      <h2>Qui est responsable de vos données ?</h2>
      <p><L k="controller" />. Contact : <L k="contactEmail" />.</p>

      <h2>Quelles données, pour quoi, sur quelle base ?</h2>
      <table>
        <thead><tr><th>Données</th><th>Finalité</th><th>Base légale</th></tr></thead>
        <tbody>
          <tr><td>Compte : nom, e-mail, téléphone (facultatif), boutique et adresse, mot de passe (conservé uniquement sous forme chiffrée)</td><td>Créer et sécuriser votre accès, organiser la tournée</td><td>Exécution du service demandé (CGU)</td></tr>
          <tr><td>Déclarations, pesées, températures, contrôles visuels, motifs, montants en espèces</td><td>Planifier, collecter, tracer chaque lot, rapprocher les espèces</td><td>Exécution du service ; obligations de traçabilité <mark className="rounded bg-amber-100 px-1">à valider</mark></td></tr>
          <tr><td>Photos jointes (facultatives)</td><td>Preuve de l’état du lot en cas de litige</td><td>Intérêt légitime ; elles restent privées</td></tr>
          <tr><td>Journal d’audit (qui a fait quoi, quand) et compteurs anti-abus</td><td>Sécurité, preuve en cas d’incident, limitation des tentatives de connexion</td><td>Intérêt légitime (sécurité)</td></tr>
          <tr><td>Demandes de réinitialisation de mot de passe (jeton conservé uniquement sous forme chiffrée, valable 1 heure, à usage unique)</td><td>Récupération d’accès</td><td>Exécution du service</td></tr>
        </tbody>
      </table>
      <p>Aucune donnée n’est vendue, aucune n’est utilisée pour de la publicité ou du profilage, aucune décision automatisée n’est prise à votre sujet.</p>

      <h2>Qui y a accès ?</h2>
      <ul>
        <li>L’administration de Loopain.</li>
        <li>Le collecteur du jour : nom et adresse de la boutique, créneau, téléphone de contact, déclaration du jour.</li>
        <li>Nos prestataires techniques : hébergeur (<L k="hostName" />, données hébergées en France) ; envoi d’e-mails transactionnels ; géocodage des adresses (service public de l’IGN).</li>
      </ul>
      <p>Transferts hors Union européenne : <L k="transfers" />.</p>

      <h2>Combien de temps ?</h2>
      <ul>
        <li>Comptes : <L k="retentionAccount" />.</li>
        <li>Photos : <L k="retentionPhotos" />.</li>
        <li>Journal d’audit : <L k="retentionAudit" />.</li>
      </ul>

      <h2>Vos droits</h2>
      <p>
        Vous pouvez demander l’accès à vos données, leur rectification, leur effacement, la limitation ou l’opposition au traitement, et la portabilité des données que vous avez fournies, en écrivant à <L k="contactEmail" />. Nous répondons dans un délai d’un mois. Pour supprimer une photo, indiquez la boutique et la date. Si vous estimez que vos droits ne sont pas respectés, vous pouvez saisir la CNIL (<a href="https://www.cnil.fr">cnil.fr</a>).
      </p>

      <h2>Cookies et stockage local</h2>
      <p>Voir la page <a href="/cookies">Cookies et stockage local</a>.</p>

      <h2>Sécurité</h2>
      <p>Connexion chiffrée (HTTPS), mots de passe chiffrés, accès cloisonné par rôle et par boutique, photos privées non accessibles par une adresse publique, sauvegardes chiffrées, journal des opérations non modifiable.</p>
    </LegalPage>
  );
}
