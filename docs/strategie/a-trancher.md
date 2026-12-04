# À trancher

Les questions qui attendent Théo, affichées dans le QG (`/qg`, bouton « À trancher », où Théo répond). Une section par décision :

```
## Titre
- **Chantier** : …
- **Depuis** : JJ/MM
- **Statut** : bientôt (facultatif : la décision arrive mais n'est pas encore prête)
- **Question** : …
- **Options** : …
- **Recommandation** : …
- **Lien** : … (facultatif)
```

Une décision tranchée est retirée d'ici et notée dans `decisions.md`. La plus urgente en haut.

## Architecture cible du moteur

- **Chantier** : Repenser le moteur de ZIK
- **Depuis** : 04/12
- **Question** : Valider la cible proposée pour le moteur du salon (noyau pur avec table des phases, un acteur par salon, protocole partagé, journal d'événements, page `/admin/coeur`) et l'ordre des étapes 0 à 5, sans réécriture ni nouveau framework ?
- **Options** : (a) valider et lancer l'étape 0 (urgences) puis 1 et 2 ; (b) valider seulement l'étape 0 pour l'instant ; (c) autre voie
- **Recommandation** : (a) : les étapes 0 à 2 rapportent seules en fiabilité, l'étape 3 (noyau) se rediscute après
- **Lien** : `docs/architecture/2026-12-04-moteur-cible.md`

## Partie coupée par une revanche : compte-t-elle ?

- **Chantier** : Suites de « les manches suivent les titres »
- **Depuis** : 29/11
- **Question** : Quand l'hôte lance une revanche depuis le récap d'une manche (avant le podium), la partie coupée n'était ni fermée en base ni gardée : ses scores disparaissaient (profil des joueurs, admin). La PR `fix/revanche-ferme-partie` la ferme et l'enregistre, donc elle apparaît dans « Mes soirées » des joueurs connectés (place, score, « 1re place » possible après une manche). Le classement de soirée, lui, ne reçoit pas ses points. On la compte ?
- **Options** : (a) compter partout : profil et classement de soirée (comme « Terminer ») ; (b) la fermer en base pour l'admin et les chiffres, mais la cacher du profil ; (c) ne rien changer
- **Recommandation** : (a), même règle que « Terminer » : des points joués devant le public ne disparaissent pas. Je fusionne la PR et ajoute le classement de soirée dès ton accord
- **Lien** : PR `fix/revanche-ferme-partie`

## Script de seed du staging sans test automatique

- **Chantier** : Suites de « les manches suivent les titres »
- **Depuis** : 27/11
- **Question** : la PR `chore/seed-playlist-courte` ajoute au seed du staging une playlist « Test · 3 titres ». C'est du SQL lancé sur la base de staging : aucun test Vitest possible sans vrai Postgres (interdit dans les tests). La définition de terminé (« test pour tout code nouveau ») n'est donc pas tenue et la PR n'est pas fusionnée. Accepter, pour les scripts de seed, une vérification sur le staging en transaction annulée à la place du test ?
- **Options** : oui (Claude fusionne et lance le seed) ; non (la PR reste ouverte, ou on la ferme et on crée la playlist à la main sur le staging)
- **Recommandation** : oui, seulement pour `scripts/seed-staging.mjs` (outil de staging, jamais lancé sur la prod) ; bloc vérifié sur le staging le 27/11 : 3 titres, compteur à 3

## Statut de vente et TVA

- **Chantier** : Argent / légal
- **Depuis** : 15/11
- **Statut** : reporté par Théo (pas de micro-entreprise pour l'instant), à revoir avant de pousser les ventes Pro
- **Question** : Tu n'as pas d'entreprise pour le moment, alors que ZIK Pro vend des abonnements à des pros (CGV et mentions légales : vendeur « Particulier », sans SIRET, « TVA non applicable » sans article de loi). Créer une micro-entreprise (gratuit, en ligne) pour encaisser ZIK Pro légalement ?
- **Options** : micro-entreprise en franchise → mention « TVA non applicable, art. 293 B du CGI » + SIRET sur /pro, CGV, factures Stripe ; ou assujetti à la TVA → prix HT + 20 % via Stripe Tax
- **Recommandation** : créer la micro-entreprise, faire confirmer la franchise de TVA par l'URSSAF ou un comptable, puis envoyer le SIRET à Claude qui corrige CGV, mentions légales, /pro et factures Stripe. Seuils de franchise services 2026 : 37 500 € / 41 250 € (à vérifier sur service-public.gouv.fr)
- **Lien** : https://formalites.entreprise.gouv.fr/
