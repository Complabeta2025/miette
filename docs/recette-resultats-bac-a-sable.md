# Résultats observés sur base jetable (bac à sable) — 28/11/2026

> **Ce ne sont PAS les résultats du VPS.** Exécution des scripts de `scripts/recette/` sur une base PostgreSQL jetable (migrations appliquées, un administrateur factice créé comme en préproduction, aucune donnée de démonstration), avec l'application démarrée sur cette base. Les résultats du VPS sont ceux que la commande de `docs/RECETTE-PREPROD.md` affichera chez vous.

Contrôles automatiques : **43/43 conformes**.

## JDD-01 · Don (journée de recette 2026-11-16)

1. RECETTE-01 déclare 12 kg de pain en don (avant 17 h Paris, avec photo).
2. L'administration génère la tournée.
3. Le collecteur enregistre « Collecté », 12 kg de pain.

| Contrôle | Résultat attendu | Résultat observé | |
|---|---|---|---|
| Enregistrement accepté | aucune erreur | aucune erreur | ✅ |
| Statut de l'arrêt | COLLECTE | COLLECTE | ✅ |
| Poids dans l'historique de la boutique | 12 kg | 12 kg | ✅ |
| Montant dû en espèces | 0,00 € | 0,00 € | ✅ |

## JDD-02 · Vente partielle (journée de recette 2026-11-17)

1. RECETTE-02 déclare 20 viennoiseries à 0,90 € (vente).
2. Le collecteur tente d'enregistrer une collecte partielle (12 pièces, 1,5 kg, 10 € remis) sans motif, puis avec motif mais sans expliquer l'écart d'espèces, puis complète.
3. Le même envoi est rejoué (même identifiant, comme après une coupure réseau).

| Contrôle | Résultat attendu | Résultat observé | |
|---|---|---|---|
| Montant déclaré | 18,00 € | 18,00 € | ✅ |
| Sans motif : refusé | refus « Indiquez le motif » | Indiquez le motif. | ✅ |
| Écart d'espèces sans explication : refusé | refus « expliquez l'écart » | 400 Les espèces remises diffèrent du montant dû : expliquez l'écart dans la note. | ✅ |
| Saisie complète acceptée | aucune erreur | aucune erreur | ✅ |
| Statut | PARTIEL | PARTIEL | ✅ |
| Montant dû sur les 12 pièces prises | 10,80 € | 10,80 € | ✅ |
| Espèces remises | 10,00 € | 10,00 € | ✅ |
| Écart d'espèces | 0,80 € | 0,80 € | ✅ |
| Motif enregistré | QUANTITE_DIFFERENTE | QUANTITE_DIFFERENTE | ✅ |
| Rejeu reconnu comme doublon | duplicate = true | duplicate = true | ✅ |
| Lignes de collecte après rejeu | 1 | 1 | ✅ |
| Entrées d'audit ajoutées par le rejeu | 0 | 0 | ✅ |

## JDD-03 · Deux rotations (journée de recette 2026-11-18)

1. Quatre boutiques déclarent 30 + 25 + 25 + 20 kg de pain.
2. L'administration génère la tournée puis valide le plan.

| Contrôle | Résultat attendu | Résultat observé | |
|---|---|---|---|
| Charge totale | 100 kg | 100 kg | ✅ |
| Nombre de rotations | 2 | 2 | ✅ |
| Chaque rotation ≤ 80 kg | toutes ≤ 80 kg | 70 kg + 30 kg | ✅ |
| Validation du plan | validé | validé | ✅ |

## JDD-04 · Arrêt trop lourd (journée de recette 2026-11-19)

1. RECETTE-05 déclare 100 kg sur un seul arrêt (RECETTE-01 : 10 kg).
2. L'administration génère la tournée et tente de valider le plan.
3. Elle annule l'arrêt reporté, puis valide à nouveau.

| Contrôle | Résultat attendu | Résultat observé | |
|---|---|---|---|
| Statut de l'arrêt de 100 kg | REPORTE | REPORTE | ✅ |
| Validation bloquée tant que l'arrêt n'est pas traité | refus mentionnant le report | RECETTE-05 est reporté faute de place : annulez-le ou replanifiez-le. | ✅ |
| Validation après annulation de l'arrêt | validé | validé | ✅ |
| Annulation tracée dans l'audit | 1 | 1 | ✅ |

## JDD-05 · Pesée excessive (journée de recette 2026-11-20)

1. RECETTE-01 déclare 70 kg ; la rotation dispose de 80 kg libres.
2. Le collecteur tente d'enregistrer 95 kg.

| Contrôle | Résultat attendu | Résultat observé | |
|---|---|---|---|
| Pesée refusée par le serveur | refus 409 « Place insuffisante » | 409 Place insuffisante dans le véhicule : 80 kg restants, 95 kg pesés. Prenez moins (collecte partielle) ou retournez au dépôt. | ✅ |
| Lignes de collecte enregistrées | 0 | 0 | ✅ |
| Statut de l'arrêt | A_FAIRE | A_FAIRE | ✅ |

## JDD-06 · Zéro, oubli, fermeture (journée de recette 2026-11-21)

1. RECETTE-02 indique « Rien à remettre aujourd'hui ».
2. RECETTE-03 ne déclare rien (oubli).
3. RECETTE-04 indique une fermeture exceptionnelle.
4. On évalue l'état du jour (administration) et la règle de rappel de 16 h 40.

| Contrôle | Résultat attendu | Résultat observé | |
|---|---|---|---|
| RECETTE-02 : état du jour | RIEN | RIEN | ✅ |
| RECETTE-03 : état du jour | MANQUANTE | MANQUANTE | ✅ |
| RECETTE-04 : fermeture exceptionnelle | fermée | fermée | ✅ |
| Rappel pour RECETTE-02 (a déclaré « rien ») | non | non | ✅ |
| Rappel pour RECETTE-03 (oubli) | oui | oui | ✅ |
| Rappel pour RECETTE-04 (fermeture exceptionnelle) | non | non | ✅ |

## JDD-07 · Correction après 17 h (journée de recette 2026-11-22)

1. RECETTE-01 déclare 8 kg à 16 h 30 ; la tournée est générée.
2. À 17 h 30 (Paris), la boutique tente de modifier sa déclaration : verrouillé.
3. Elle demande une correction (+2 kg) ; l'administration l'applique.

| Contrôle | Résultat attendu | Résultat observé | |
|---|---|---|---|
| Modification directe après la limite refusée | refus « heure limite » | L'heure limite de déclaration (17:00) est passée. | ✅ |
| Charge de l'arrêt après validation | 10 kg | 10 kg | ✅ |
| Quantité déclarée corrigée | 10 kg | 10 kg | ✅ |
| Correction dans l'audit | 1 | 1 | ✅ |
| Demande de correction | RESOLU | RESOLU | ✅ |

## JDD-08 · Hors ligne

1. Sur un téléphone connecté en tant que RECETTE-CARGO, ouvrir la tournée du jour, puis activer le mode avion.
2. Ouvrir un arrêt, saisir « Collecté », un poids, « Conforme », valider : « Pas de réseau… gardé sur le téléphone ».
3. Sur la liste, le bandeau indique « N enregistrement(s) sur cet appareil, en attente d'envoi ».
4. Désactiver le mode avion : le bandeau passe à « synchronisé ✓ » et l'arrêt apparaît « Collecté » une seule fois.

> À JOUER SUR UN VRAI TÉLÉPHONE (impossible depuis le serveur). Couvert en automatique par e2e/hors-ligne.spec.ts (simulation de coupure réseau et de session expirée).

## JDD-09 · Confidentialité (journée de recette 2026-11-16)

1. Connexion réelle (HTTP) en tant que RECETTE-03, RECETTE-01 puis RECETTE-CARGO.
2. Chacun tente d'ouvrir la photo jointe à la déclaration de RECETTE-01 (JDD-01).
3. Un refus renvoie 404 : le serveur ne confirme même pas l'existence du fichier.

| Contrôle | Résultat attendu | Résultat observé | |
|---|---|---|---|
| Sans connexion | 401 | 401 | ✅ |
| RECETTE-01 (propriétaire) lit sa photo | 200 (image/jpeg) | 200 (image/jpeg) | ✅ |
| RECETTE-03 (autre boulangerie) lit la photo de RECETTE-01 | 404 | 404 | ✅ |
| RECETTE-CARGO (collecteur de la tournée) lit la photo | 200 (image/jpeg) | 200 (image/jpeg) | ✅ |

## AUDIT · Journal d'audit après la recette

1. Vérification de la chaîne de hachage de tout le journal.

| Contrôle | Résultat attendu | Résultat observé | |
|---|---|---|---|
| Chaîne intacte | intacte | intacte (75 entrées) | ✅ |

