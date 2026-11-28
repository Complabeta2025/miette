# Éléments légaux et opérationnels à valider avant publication

Les textes (mentions légales, CGU, confidentialité, cookies, contact) décrivent le fonctionnement réel de
l'application, mais **aucune information juridique n'a été inventée**. Chaque point ci-dessous correspond à une
variable d'environnement (voir `.env.example`). En production (`APP_ENV=production`), les pages légales ne sont
pas publiées tant qu'une information obligatoire manque ; en préproduction elles s'affichent en brouillon avec
les champs manquants surlignés « À valider ».

| # | À valider | Variable | Responsable | Action attendue |
|---|-----------|----------|-------------|-----------------|
| 1 | Éditeur : dénomination, forme, capital, siège | `LEGAL_PUBLISHER_*` | Propriétaire | Communiquer les informations d'immatriculation |
| 2 | SIREN/SIRET, RCS, TVA | `LEGAL_REGISTRATION`, `LEGAL_VAT` | Propriétaire | idem |
| 3 | Directeur de la publication | `LEGAL_DIRECTOR` | Propriétaire | Désigner |
| 4 | Contact (e-mail surveillé, téléphone facultatif) | `LEGAL_CONTACT_*` | Propriétaire | Créer et surveiller la boîte |
| 5 | Hébergeur (nom, adresse) | `LEGAL_HOST_*` | Propriétaire | Recopier depuis le contrat Scaleway |
| 6 | Responsable de traitement | `LEGAL_DATA_CONTROLLER` | Propriétaire / conseil | Confirmer |
| 7 | Durées de conservation (comptes, photos, journal d'audit) | `LEGAL_RETENTION_*` | Propriétaire / conseil | Fixer ; la purge n'est pas automatisée dans ce pilote |
| 8 | Transferts hors UE (prestataire d'e-mails) et garanties | `LEGAL_TRANSFERS` | Propriétaire / conseil | Vérifier le DPA du prestataire |
| 9 | Juridiction compétente | `LEGAL_JURISDICTION` | Conseil | Choisir |
| 10 | Rôles dans la vente : qui vend, qui achète, qui encaisse, propriété du lot, justificatif, besoin de CGV/convention | `LEGAL_SALES_ROLES` | Conseil | À trancher : le paiement en espèces ne règle pas la question |
| 11 | Protocole hygiène/transport (produits autorisés, chaîne du froid, dates, allergènes, refus, rappel de lot) | `LEGAL_FOOD_PROTOCOL` | Propriétaire + DDPP/conseil | Faire valider avant le terrain ; catégories sensibles désactivées d'ici là |
| 12 | Marque « Loopain » (disponibilité, dépôt INPI) | — | Propriétaire | Vérification antériorités |
| 13 | Base légale « obligation de traçabilité » dans la confidentialité | — | Conseil | Confirmer ou retirer |
| 14 | Absence de bandeau de cookies (seuls des traceurs strictement nécessaires) | — | Conseil | Confirmer l'analyse |

À chaque modification substantielle des CGU, incrémenter `LEGAL_VERSION` (`lib/legal.ts`) : chaque compte devra
accepter à nouveau à la connexion suivante.
