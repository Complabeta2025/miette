import { LegalPage, L } from "@/components/legal/legal-page";

export const metadata = { title: "Conditions générales d’utilisation" };

export default function Page() {
  return (
    <LegalPage title="Conditions générales d’utilisation">
      <h2>1. Objet</h2>
      <p>Loopain organise, à titre de pilote à Paris 11<sup>e</sup> et alentours, la collecte groupée des invendus de boulangeries : déclaration par la boulangerie, planification d’une tournée, enlèvement par un collecteur, confirmation et traçabilité.</p>

      <h2>2. Comptes et rôles</h2>
      <ul>
        <li><strong>Boulangerie</strong> : déclare ses invendus et signale les problèmes. L’inscription est gratuite pendant le pilote et reste en attente jusqu’à validation par l’administration, qui vérifie l’adresse et le créneau de passage.</li>
        <li><strong>Collecteur</strong> : réalise la tournée, pèse les lots, contrôle leur état et enregistre le résultat de chaque arrêt.</li>
        <li><strong>Administration</strong> : valide les comptes, planifie et valide les tournées, traite les incidents et les demandes de correction.</li>
      </ul>
      <p>Chaque utilisateur protège ses identifiants et signale tout accès non autorisé.</p>

      <h2>3. Horaires, déclaration et modifications</h2>
      <p>Sauf réglage propre à la boutique, la déclaration se fait avant 17 h et le collecteur passe entre 17 h 30 et 19 h 30. Les horaires de votre boutique sont affichés dans votre espace. La déclaration peut être modifiée jusqu’à l’heure limite. Après celle-ci, une correction se demande via « Demander une correction » et n’est appliquée qu’après validation par l’administration, tant que l’arrêt n’est pas traité. Une fermeture exceptionnelle peut être indiquée à l’avance, ou le jour même avant l’heure limite. « Rien à remettre aujourd’hui » est une déclaration à part entière.</p>
      <p>Loopain peut modifier ou annuler une tournée ou un arrêt (capacité du véhicule, indisponibilité, incident) ; la boutique concernée en est informée dans l’application.</p>

      <h2>4. Collecte et pesée</h2>
      <p>Le poids net pesé par le collecteur à l’enlèvement fait foi. Le collecteur peut refuser tout ou partie d’un lot non conforme (état, température, emballage) ou en prendre une partie seulement, en indiquant un motif. Les quantités déclarées en pièces servent uniquement à estimer la charge.</p>

      <h2>5. Dons et ventes à prix réduit</h2>
      <p>Chaque ligne déclarée est soit un don, soit une vente à prix réduit au prix par kilo ou par pièce indiqué par la boutique. <strong>Le seul mode de règlement pendant le pilote est l’espèce, remise en main propre à l’enlèvement</strong>, sur les quantités réellement prises. Le montant dû et les espèces effectivement remises sont enregistrés ; tout écart est expliqué et conservé.</p>
      <p>Rôles dans la vente (qui vend, qui achète, qui encaisse, propriété du lot, justificatif) : <L k="salesRoles" />.</p>

      <h2>6. Hygiène, transport et responsabilités</h2>
      <p>Protocole applicable : <L k="foodProtocol" />. Les produits sensibles (froid, produits frais) ne sont pas collectés tant qu’un protocole ne les autorise pas expressément. Chacun reste responsable de la conformité de ce qu’il remet ou prend en charge, dans le cadre de ses obligations légales.</p>

      <h2>7. Photos et contenus</h2>
      <p>Les photos jointes à une déclaration sont facultatives, restent privées, ne servent qu’à la traçabilité et au traitement d’un litige, et sont conservées pour la durée indiquée dans la <a href="/confidentialite">politique de confidentialité</a>. Leur publication (site, réseaux sociaux, témoignage, logo) requiert une autorisation distincte et écrite, que vous pouvez retirer.</p>

      <h2>8. Incidents et contact</h2>
      <p>Tout incident se signale depuis « Signaler un problème » ou via la page <a href="/contact">Contact</a>.</p>

      <h2>9. Données personnelles</h2>
      <p>Le traitement des données est décrit dans la <a href="/confidentialite">politique de confidentialité</a> et la page <a href="/cookies">Cookies et stockage local</a>.</p>

      <h2>10. Évolution des CGU</h2>
      <p>En cas de modification substantielle, une nouvelle version est publiée et chaque utilisateur doit l’accepter à sa prochaine connexion. La version acceptée et la date d’acceptation sont enregistrées.</p>

      <h2>11. Droit applicable</h2>
      <p>Droit français. Juridiction compétente : <L k="jurisdiction" />.</p>
    </LegalPage>
  );
}
