import { LegalPage } from "@/components/legal/legal-page";

export const metadata = { title: "Cookies et stockage local" };

export default function Page() {
  return (
    <LegalPage title="Cookies et stockage local">
      <p>
        Loopain n’utilise <strong>aucun cookie publicitaire, aucun outil de mesure d’audience, aucun pixel de suivi et aucun script tiers</strong>. Les e-mails ne contiennent ni suivi d’ouverture ni suivi de clics. Seuls des éléments strictement nécessaires au fonctionnement sont utilisés ; c’est pourquoi aucun bandeau de consentement n’est affiché. Si un traceur non nécessaire devait être ajouté, il resterait bloqué tant que vous n’avez pas accepté, et le refus comme le retrait seraient aussi simples que l’acceptation.
      </p>
      <h2>Inventaire</h2>
      <table>
        <thead><tr><th>Élément</th><th>Rôle</th><th>Durée</th></tr></thead>
        <tbody>
          <tr><td>Cookie de session (authjs.session-token)</td><td>Vous garder connecté·e ; protégé (HttpOnly, SameSite)</td><td>Session de connexion</td></tr>
          <tr><td>Cookies techniques Auth.js (csrf-token, callback-url)</td><td>Sécuriser la connexion contre les requêtes frauduleuses</td><td>Session</td></tr>
          <tr><td>IndexedDB « loopain-sync » (collecteur)</td><td>Garder sur l’appareil les enlèvements saisis hors ligne jusqu’à leur envoi ; cloisonnée par compte</td><td>Jusqu’à l’envoi ou la suppression</td></tr>
          <tr><td>Cache du navigateur (service worker)</td><td>Afficher la tournée et les fiches d’arrêt sans réseau ; vidé à la déconnexion pour les pages</td><td>Jusqu’à la déconnexion ou la mise à jour</td></tr>
        </tbody>
      </table>
      <h2>Services tiers contactés</h2>
      <ul>
        <li>Fonds de carte (collecteur et administration uniquement) : le navigateur charge des tuiles depuis tile.openstreetmap.org, qui voit alors l’adresse IP de l’appareil. Aucun cookie n’est déposé. La carte n’est jamais nécessaire pour déclarer ses invendus.</li>
        <li>Géocodage des adresses (service public de l’IGN, appelé par nos serveurs lors d’une inscription ou d’une saisie d’adresse) : l’adresse saisie lui est transmise, pas votre identité.</li>
        <li>E-mails transactionnels : voir la <a href="/confidentialite">politique de confidentialité</a>.</li>
      </ul>
      <p>Vous pouvez à tout moment effacer les données du site dans les réglages de votre navigateur ; vous serez déconnecté·e et les enlèvements non envoyés sur cet appareil seraient perdus : envoyez-les d’abord.</p>
    </LegalPage>
  );
}
