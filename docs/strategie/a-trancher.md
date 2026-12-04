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

## Partie coupée par une revanche : compte-t-elle ?

- **Chantier** : Suites de « les manches suivent les titres »
- **Depuis** : 29/11
- **Question** : Quand l'hôte lance une revanche depuis le récap d'une manche (avant le podium), la partie coupée n'était ni fermée en base ni gardée : ses scores disparaissaient (profil des joueurs, admin). La PR `fix/revanche-ferme-partie` la ferme et l'enregistre, donc elle apparaît dans « Mes soirées » des joueurs connectés (place, score, « 1re place » possible après une manche). Le classement de soirée, lui, ne reçoit pas ses points. On la compte ?
- **Options** : (a) compter partout : profil et classement de soirée (comme « Terminer ») ; (b) la fermer en base pour l'admin et les chiffres, mais la cacher du profil ; (c) ne rien changer
- **Recommandation** : (a), même règle que « Terminer » : des points joués devant le public ne disparaissent pas. Je fusionne la PR et ajoute le classement de soirée dès ton accord
- **Lien** : PR `fix/revanche-ferme-partie`

## Statut de vente et TVA

- **Chantier** : Argent / légal
- **Depuis** : 15/11
- **Statut** : reporté par Théo (pas de micro-entreprise pour l'instant), à revoir avant de pousser les ventes Pro
- **Question** : Tu n'as pas d'entreprise pour le moment, alors que ZIK Pro vend des abonnements à des pros (CGV et mentions légales : vendeur « Particulier », sans SIRET, « TVA non applicable » sans article de loi). Créer une micro-entreprise (gratuit, en ligne) pour encaisser ZIK Pro légalement ?
- **Options** : micro-entreprise en franchise → mention « TVA non applicable, art. 293 B du CGI » + SIRET sur /pro, CGV, factures Stripe ; ou assujetti à la TVA → prix HT + 20 % via Stripe Tax
- **Recommandation** : créer la micro-entreprise, faire confirmer la franchise de TVA par l'URSSAF ou un comptable, puis envoyer le SIRET à Claude qui corrige CGV, mentions légales, /pro et factures Stripe. Seuils de franchise services 2026 : 37 500 € / 41 250 € (à vérifier sur service-public.gouv.fr)
- **Lien** : https://formalites.entreprise.gouv.fr/
