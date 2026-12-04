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

## Fonction Supabase `send-contact` : la supprimer ?

- **Chantier** : SEO lot 1 (retrait de /portfolio, PR #632)
- **Depuis** : 04/12
- **Question** : /portfolio retiré, la fonction `send-contact` (`supabase/functions/send-contact/`, déclarée dans `supabase/config.toml`) n'a plus aucun appelant. Elle reste déployée et appelable par n'importe qui avec la clé publique du site (`verify_jwt` ne demande qu'un jeton, la clé anonyme en est un) : chaque appel t'envoie un mail via Resend, à ton adresse écrite en dur dans le code. Le champ `source` est inséré sans échappement dans l'objet et le HTML du mail. On la supprime ?
- **Options** : (a) supprimer : fichiers de la fonction, bloc `[functions.send-contact]` de `config.toml`, et retrait de la fonction déployée sur le staging et la prod ; (b) la garder pour un portfolio sur un domaine perso, en échappant `source` et en limitant les appels ; (c) ne rien changer
- **Recommandation** : (a). Si un portfolio perso revient, il aura son propre formulaire hors du projet ZIK
- **Lien** : PR #632

## Statut de vente et TVA

- **Chantier** : Argent / légal
- **Depuis** : 15/11
- **Statut** : reporté par Théo (pas de micro-entreprise pour l'instant), à revoir avant de pousser les ventes Pro
- **Question** : Tu n'as pas d'entreprise pour le moment, alors que ZIK Pro vend des abonnements à des pros (CGV et mentions légales : vendeur « Particulier », sans SIRET, « TVA non applicable » sans article de loi). Créer une micro-entreprise (gratuit, en ligne) pour encaisser ZIK Pro légalement ?
- **Options** : micro-entreprise en franchise → mention « TVA non applicable, art. 293 B du CGI » + SIRET sur /pro, CGV, factures Stripe ; ou assujetti à la TVA → prix HT + 20 % via Stripe Tax
- **Recommandation** : créer la micro-entreprise, faire confirmer la franchise de TVA par l'URSSAF ou un comptable, puis envoyer le SIRET à Claude qui corrige CGV, mentions légales, /pro et factures Stripe. Seuils de franchise services 2026 : 37 500 € / 41 250 € (à vérifier sur service-public.gouv.fr)
- **Lien** : https://formalites.entreprise.gouv.fr/
