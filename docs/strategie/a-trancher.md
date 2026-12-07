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

## PR #682 : fusionner sans essai du SQL sur le staging ?

- **Chantier** : Admin « régie » (ménage de l'étoile polaire)
- **Depuis** : 07/12
- **Question** : la routine n'a pas pu essayer la migration sur le staging avant la fusion (le MCP Supabase demande une confirmation pour un `drop function`, personne pour répondre). CI verte, relecture « fusionnable ». On fusionne et la CI l'applique au staging ?
- **Options** : (a) fusionner : la CI applique la migration sur le staging, Claude relit les conseillers juste après (si elle échouait, le déploiement `[DEV]` attend le correctif) ; (b) tu confirmes l'essai sur le staging dans une session où tu es là, puis fusion
- **Recommandation** : (a), deux `drop function` et une fonction recopiée sans deux colonnes, comparée ligne à ligne par la relecture
- **Lien** : https://github.com/Tfoucher5/ZIK/pull/682

## /admin/coeur : à côté de /admin/salons ou à sa place ?

- **Chantier** : Vague 2, lot 2b (question 2 de la fiche moteur)
- **Depuis** : 05/12
- **Question** : le cœur (un salon en direct : phase, écrans, minuteurs, fil du journal) remplace-t-il le direct de /admin/salons, pour n'avoir qu'une page de dépannage, ou vient-il à côté ?
- **Options** : (a) à côté : /admin/salons garde la liste, les hôtes et le dépannage (pause, passer, chat), le cœur est la vue détaillée d'un salon ; (b) à la place : les actions de dépannage passent dans le cœur et le direct de /admin/salons disparaît
- **Recommandation** : (a), fait ainsi dans le lot 2b, rien à défaire. (b) se fera plus simplement avec l'admin en 9 espaces (lot 5)
- **Lien** : /mnt/project-files/vague2/moteur/fiche.md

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
