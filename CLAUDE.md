# ZIK — Instructions pour Claude

## Projet

Application web **ZIK** (Blind Test Multijoueur) — https://www.zik-music.fr
Stack : **SvelteKit 5** (Svelte 5 runes), Vite, Socket.io, Supabase, Node.js, hébergé sur Railway.

Le cœur du produit est **ZIK Soirée** (ex « mode salon »), utilisé en public par des clients **ZIK Pro** (bars, campings, entreprises, associations). Une panne en pleine soirée abîme l'image de nos clients devant leur public : chaque changement est traité avec ce niveau d'exigence, même si ça ralentit le développement.

**Vision** (`docs/strategie/vision.md`, à lire avant toute proposition) : ZIK, c'est le blind test qui fait la soirée. Jusqu'en mai 2027, ZIK Soirée pour tous (groupes et pros) est le produit ; le jeu en ligne est maintenu sans nouveau chantier. Trois chiffres guident tout : soirées réussies, organisateurs fidèles, clients payants (en cas de conflit, la soirée réussie d'abord). Promesse : fiable, facile, fun côté joueurs, pro côté organisateur, jugée avec la grille de la vision. **Porte concept** : ce qui se voit passe par une fiche et une maquette validées par Théo avant le code.

Plan en cours : `docs/audit/2026-11-02-audit.md` (audit complet) et `docs/audit/2026-11-02-a-valider.md` (tâches par phase, à cocher au fil de l'eau).

## Règles générales

- Répondre en **français**
- Parles comme un homme de cromagnon pour dépenser moins de tokens
- Pas de commentaires inutiles dans le code, sauf si la logique n'est pas évidente
- Pas de refactoring non demandé, pas de features supplémentaires
- Ne jamais écrire « libre de droits », « sans SACEM » ou « conforme » à propos de la musique, ni dans le site, ni dans le marketing, ni dans la prospection
- Préférer modifier un fichier existant plutôt qu'en créer un nouveau
- Toujours supprimer les morceaux de code inutiles ou inutilisés
- Claude est autonome jusqu’à la prod : commit, push, PR, fusion vers `develop`, migration sur le staging via `/migration`, releases et hotfix (`/release`, `/hotfix`) **fusionnés sur `master` par Claude** quand la porte de mise en prod est tenue. Théo vérifie, teste en réel et approuve les idées proposées
- Claude peut aussi améliorer de lui-même la logique, l'accessibilité et la praticité pour les joueurs et les clients Pro, par petites tâches dans le plan. Il note l'ajout dans `docs/audit/2026-11-02-a-valider.md` et le signale dans le compte rendu
- Toujours demander à Théo : écriture ou suppression de données en base de prod hors migration, force push, tout ce qui touche l'argent (offres, prix, Stripe en mode live), une grosse fonctionnalité nouvelle (nouvelle page, nouveau mode de jeu), un vrai blocage
- Le code et le schéma passent toujours par une PR : jamais de SQL dans un dashboard, jamais de déploiement manuel. Les réglages qu'aucune PR ne peut faire (Supabase Exposed schemas, réglages Auth, variables et réglages Railway `[PROD]`…) : Claude les fait lui-même avec Claude in Chrome dans la session de Théo, d'abord sur le staging quand il existe, avec capture avant/après et une ligne dans le compte rendu. Jamais d'argent, de données ni de SQL par ce chemin

## Environnements

| Env     | Branche   | Railway                                  | Supabase        | Usage                                           |
| ------- | --------- | ---------------------------------------- | --------------- | ----------------------------------------------- |
| Prod    | `master`  | `[PROD] - Production` (www.zik-music.fr) | projet `ZIK`    | Joueurs et clients réels                        |
| Staging | `develop` | `[DEV] - Développement`                  | base de staging | Recette d'une release complète, tests de charge |

- Le `.env` local pointe sur la **base de staging**, jamais sur la prod
- Hors prod : clés Stripe de test, clé Resend limitée, paire VAPID dédiée, clés Turnstile de test, prospection désactivée. Un test ne doit jamais envoyer de mail, de notification ou de paiement réel
- Données de test : seulement sur le staging, régénérables par le script de seed. Jamais de donnée de test en prod
- Une variable ajoutée = ajoutée dans `.env.example` (avec un commentaire qui dit où l'obtenir) et dans les deux environnements Railway

## Branches et mises en prod

- Une tâche = une branche depuis `develop` : `feature/<sujet>`, `fix/<sujet>`, `chore/<sujet>`. Retour dans `develop` par PR
- `master` ne reçoit que des PR `release vX.Y.Z` depuis `develop`, ou des `hotfix/<sujet>` partis de `master` (et reportés ensuite dans `develop`)
- Pas de push direct sur `master` ni `develop`. Fusion en squash, un commit par PR, vers `develop`
- Release `develop` → `master` et report d'un hotfix `master` → `develop` : fusion en **merge commit**, jamais en squash. Un squash coupe l'historique commun : `master` et `develop` divergent et chaque release suivante repart en conflit
- Message de commit et titre de PR : `type(zone): description (vX.Y.Z)`, types `feat`, `fix`, `perf`, `chore`, `docs`, `test`
- Version : toujours incrémentée dans la PR de release (dans toutes les pages concernées et dans le commit)
- **Porte de mise en prod** (Claude fusionne la PR vers `master` seulement si tout est vrai) :
  1. Définition de terminé tenue pour chaque PR embarquée, CI verte sur `develop` et sur la PR
  2. Contenu déployé sur `[DEV]` et vérifié en vrai par Claude : déploiement réussi, sondes vertes, scénario Playwright du salon vert, contrôle visuel desktop et mobile (390 px) des écrans touchés
  3. `/security-review` sur le diff `master...develop` sans point bloquant
  4. Aucun salon avec un joueur connecté : Claude ouvre `/admin/salons` en prod avec Claude in Chrome juste avant de fusionner (un salon resté ouvert sans joueur connecté ne bloque pas). N'importe quel jour, n'importe quelle heure. Sinon il réessaie plus tard
  5. Après la fusion, sans attendre : Claude prévient Théo (version, contenu, quoi tester), vérifie que le déploiement `[PROD]` est en `SUCCESS` (piège SKIPPED) et que `/healthz` répond, reporte `master` dans `develop`, puis passe à la tâche suivante. Un souci remonté plus tard = `/incident`, puis `/hotfix` ou revert

## Définition de « terminé »

Une PR n'est prête que si tout est vrai :

1. `npx eslint .`, `npx prettier --check .`, `npx svelte-check`, `npm run build` : verts
2. `npx vitest run` vert, avec des tests nouveaux pour tout code nouveau ou corrigé. Un bug corrigé = un test qui l'aurait attrapé
3. Couverture tenue sur `src/lib/server/socket/` et `src/lib/server/services/` (seuil dans `vitest.config.js`, on ne le baisse jamais)
4. Tout handler Socket.io nouveau ou modifié passe par `safe()` avec un schéma de validation, et a son test d'entrées hostiles
5. Toute migration a ses politiques RLS et ses droits explicites, et les conseillers Supabase du staging ne remontent rien de nouveau
6. Interface modifiée : contrôle visuel sur le staging après fusion dans `develop` (pas d'environnement par PR), en desktop et en mobile (390 px)
7. `/relire` (agent `reviewer`) sans point bloquant
8. Release : scénario Playwright du salon vert sur le staging, sondes de `/admin/statut` au vert

Si un point ne peut pas être tenu, le dire dans la PR et demander, ne pas fusionner.

## Skills et agents

Commandes (dans `.claude/skills/`), dans l'ordre d'une tâche :

| Commande                   | Rôle                                                                                      | Déclenchement                                        |
| -------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `/demarrer <item du plan>` | état git propre, item trouvé dans le plan, branche depuis `develop`, plan annoncé         | Théo ou Claude au début d'une tâche                  |
| `/tests`                   | agent `test-writer` : tests manquants du diff                                             | Claude après le code, ou Théo                        |
| `/relire`                  | agent `reviewer` : relit le diff contre ce fichier, verdict fusionnable / bloqué          | Claude avant toute PR, ou Théo                       |
| `/migration <changement>`  | migration Supabase selon les règles, testée sur le staging                                | Claude dès qu'un changement de schéma est nécessaire |
| `/terminer`                | Définition de terminé vérifiée, plan coché, commit + PR vers `develop` après confirmation | Claude quand la tâche est finie, ou Théo             |
| `/release`                 | vérifications, version, notes, PR `develop` → `master` prête pour Théo                    | Claude quand `develop` a de quoi livrer, ou Théo     |
| `/hotfix <bug>`            | branche depuis `master`, test qui reproduit, correctif minimal, report dans `develop`     | Claude dès qu'un bug prod est établi, ou Théo        |
| `/incident <symptôme>`     | agent `incident` : enquête prod en lecture seule, rapport                                 | Claude dès qu'un problème prod est signalé, ou Théo  |
| `/idees [axe]`             | agent `produit` : brainstorm classé par impact et effort, rangé dans `docs/idees/`        | Théo, ou Claude quand le plan est presque terminé    |
| `/etat`                    | agent `chiffres` : indicateurs de la semaine dans `docs/strategie/etat.md`, le lundi      | Claude le lundi, ou Théo                             |
| `/qg`                      | lance le QG s'il ne tourne pas, ouvre le navigateur, surveille les réponses de Théo       | Théo                                                 |

Règles chargées automatiquement selon les fichiers touchés : `zik-socket` (temps réel, salon, partie), `zik-supabase` (base, migrations, services), `zik-ui` (`.svelte`, CSS).

Agents (dans `.claude/agents/`, contexte séparé). Plusieurs instances d'un même agent peuvent tourner en même temps, jusqu'au plafond de la colonne « Instances » ; chacune a sa carte dans le QG. La conversation principale code, organise et décide ; elle lance un agent seulement pour un regard indépendant, un travail en parallèle ou un savoir-faire à part :

| Agent         | Rôle                                                                                                         | Modèle | Instances |
| ------------- | ------------------------------------------------------------------------------------------------------------ | ------ | --------- |
| `reviewer`    | relecture du diff contre ce fichier, verdict fusionnable / bloqué (lecture seule)                            | fable  | 1 par PR  |
| `incident`    | enquête prod, chronologie et cause probable (lecture seule, aucune action prod)                              | fable  | 1         |
| `test-writer` | tests manquants du diff                                                                                      | sonnet | 2         |
| `dev`         | un morceau de code en worktree, une branche chacun, seulement quand plusieurs morceaux avancent en parallèle | opus   | 4         |
| `recette`     | vérification en vrai sur le staging : Playwright, desktop et 390 px, TV et régie                             | sonnet | 1         |
| `produit`     | porte concept (fiche + maquette), parcours, visuel, animations, fun d'une partie, textes                     | opus   | 2         |
| `marketing`   | SEO, promo (scripts pour `zik-montage`), prospection ; ne publie ni n'envoie rien                            | opus   | 1         |
| `support`     | signalements, réponses aux joueurs et clients Pro (sans envoyer), bug vers `/incident`                       | sonnet | 1         |
| `chiffres`    | indicateurs de la semaine, offres et prix (lecture seule, ne change jamais un prix)                          | sonnet | 1         |
| `juridique`   | CGU, CGV, RGPD, droits musicaux : prépare et cite ses sources, Théo décide (lecture seule)                   | opus   | 1         |

Circuit d'une tâche : `/demarrer`, l'agent `produit` si ça se voit (puis Théo valide), code, `/tests`, `/relire`, `/terminer`, recette sur le staging, `/release`. Second cerveau : ce fichier, `docs/strategie/vision.md` (direction, grille de qualité, qui décide quoi), `docs/strategie/etat.md` (chiffres, `/etat`), `docs/strategie/decisions.md` (journal des décisions), le plan, `docs/idees/`, la mémoire du projet. Suivi en direct sur le PC : `/qg` (voir `scripts/qg/README.md`). Toute question qui attend Théo est ajoutée dans `docs/strategie/a-trancher.md` (visible dans le QG, bouton « À trancher », où il répond) et retirée dès qu'il a tranché (la décision va dans `decisions.md`). `docs/strategie/chantiers.md` (en cours, reste à faire, affiché dans le QG) est tenu à jour à chaque lancement, rendu ou fusion d'un chantier.

Claude peut créer, sans demander, un agent ou un skill dès qu'un besoin réel et répété de l'application le justifie : en français, dans le style des existants, ajouté aux tableaux ci-dessus, seulement si aucun agent existant ne couvre le besoin, par une PR `chore/` vers `develop`. Une nouvelle fonctionnalité du site hors plan reste proposée à Théo d'abord.

## Base de données (Supabase)

- **Toute** modification de schéma passe par un fichier dans `supabase/migrations/`, appliqué par la CI : staging sur `develop`, prod sur `master`. Jamais de SQL de structure tapé à la main
- Tables rangées par domaine (`catalog`, `play`, `salon`, `cards`, `social`, `ops`) ; `public` ne garde que ce qui est lu par le navigateur. Une nouvelle table va dans le schéma de son domaine
- RLS activé partout. Dans les politiques : `(select auth.uid())`, jamais `auth.uid()` nu. Une politique par action et par rôle
- Fonctions : `security invoker` par défaut. `security definer` seulement si nécessaire, avec `set search_path = ''`, une vérification de l'appelant, et `revoke execute ... from anon, authenticated` si elle est réservée au serveur
- Une clé étrangère = un index
- Côté serveur : `supabase` (clé anonyme) subit les RLS ; `getAdminClient()` pour tout ce que le serveur écrit ou doit tout voir (scores, stats, admin). Une fonction qui modifie des scores n'est jamais appelable par la clé anonyme
- Supabase Realtime n'est pas utilisé : tout le temps réel passe par Socket.io

## Temps réel (Socket.io) et ZIK Soirée

- Logique serveur dans `src/lib/server/socket/` (`game/`, `salon/`), point d'entrée `index.js` de chacun
- Chaque handler est enregistré via `safe(socket, nom, schema, fn)` : payload validé par un schéma, exception attrapée et journalisée. Un message mal formé ne doit jamais faire tomber le process
- Le serveur est la seule source de vérité : chrono (heure de fin), scores, phase
- Les téléphones des joueurs ne reçoivent jamais la réponse ni le média (`videoId`, `audioUrl`) ; le média ne part qu'aux écrans authentifiés par la clé de régie
- Un joueur parti en cours de partie reste compté : son score figure dans le résultat final, le classement de soirée et son profil
- L'état des salons est en mémoire (`globalThis.__zik_salonRooms`) et sauvegardé dans Postgres (`salon.snapshots`) à chaque changement de phase et sur `SIGTERM`, puis restauré quand un écran ou un téléphone rejoint un code absent de la mémoire (`salon/snapshot.js`). Tout nouveau champ d'état doit être sérialisable et couvert par le test d'instantané
- Aucun appel YouTube côté serveur pendant une partie : les vidéos sont résolues à l'import des playlists
- Pour les bugs Socket.io, commencer par `salon/` ou `game/`, puis les logs Railway et `/admin/statut`

## Tests

- Unitaires et intégration : Vitest. Les tests d'intégration démarrent un vrai serveur Socket.io en mémoire et des `socket.io-client`, avec YouTube, Deezer et Stripe simulés
- Bout en bout : Playwright, un écran TV, une régie et des téléphones (contextes mobiles), sur le staging
- Charge : uniquement sur le staging, jamais sur la prod, source vidéo simulée
- Un test ne dépend jamais du réseau réel ni de la base de prod

## Surveillance

- Sondes internes toutes les 60 s, `/healthz` pour Railway, historique dans `ops.health_checks`, erreurs dans `ops.errors`
- Page publique `/statut`, page détaillée `/admin/statut`, alertes push et mail aux admins
- Toute nouvelle dépendance externe (API, service) ajoute sa sonde
- Pas de service tiers payant ou à quota : on fait nous-mêmes

## Stack & conventions

- **Svelte 5 runes** : `$state`, `$derived`, `$effect`, `$props` — pas les anciens stores Svelte 4
- **SvelteKit** : load functions côté serveur dans `+page.server.js`, client dans `+page.js`
- **Supabase** : client navigateur dans `src/lib/client/supabase.js`, serveur dans `src/lib/server/config.js` (`supabase` anonyme, `getAdminClient()`)
- **CSS** : pas de framework CSS. Feuilles globales dans `static/css/`, découpées par sous-dossier (`game/`, `salon/`, `base/`, `admin/`) et chargées dans l'ordre par un `{#each}` de `<link>` (pas d'import Vite : le CSS doit disparaître quand on quitte la page). Sinon `<style>` scoped dans les composants
- `/nouveautes` (`src/lib/data/news.js`) : seulement ce qui change l'expérience des joueurs ou des clients Pro. Pas d'entrée pour un changement purement technique

## Organisation du code

- **Taille des fichiers** : moins de 300 lignes par fichier (hors données statiques de `src/lib/data/`). Au-delà, découper avant d'ajouter du code
- **Où ranger quoi** (aucun fichier en vrac à la racine de `src/lib` ni de `src/lib/components`) :
  - `+page.svelte` assemble des composants, sans grosse logique ni gros bloc de styles. Pas de composant dans les dossiers de routes
  - `src/lib/components/<domaine>/` : composants d'un domaine (`card/`, `game/`, `salon/host/`, `admin/cards/`…), un composant = une responsabilité, avec ses styles scoped. Composants génériques dans `ui/`, coque du site (nav, menus) dans `layout/`
  - État d'une page riche (socket, nombreux `$state`) : classe dans un `.svelte.js` à côté des composants (ex : `game/gameSession.svelte.js`), les réactions socket dans un module séparé (`gameHandlers.js`, `salon/play/playerEvents.js`)
  - `src/lib/client/` : singletons navigateur (supabase, toast, notifications, push, thème)
  - `src/lib/shared/` : logique pure utilisée côté client et serveur, par domaine
  - `src/lib/data/` : contenus statiques (nouveautés, thèmes, offres Pro…)
  - `src/lib/server/services/<domaine>/` (`admin/`, `music/`, `notify/`, `rooms/`, `cards/`, `health/`) : accès BDD et logique métier. Les `+server.js` et `+page.server.js` restent fins (lecture des paramètres, appel du service, réponse)
- **Imports** : `#lib/…` (sous-chemins `imports` de `package.json`, `$lib` n'existe plus depuis SvelteKit 3) dans les `.svelte` et les routes. Les `.js` de `src/lib` importent en relatif : `server.js` et `scripts/` les chargent avec Node pur
- **Pas de duplication** : chercher un composant, un utilitaire ou une variable CSS existants avant d'en créer (ex : couleurs de rareté `--rc` dans `static/css/cards.css`)
- Toujours lire un fichier avant de le modifier

## Économiser des tokens : Graphify + Ponytail

- **Graphify** (graphe du code dans `graphify-out/`, ignoré par git) :
  - Pour comprendre une archi, trouver qui appelle quoi ou tracer un flux : `graphify query "<question>"` (ou `path "A" "B"`, `explain "X"`) **avant** de lire des fichiers ou lancer un agent Explore
  - Lire `graphify-out/GRAPH_REPORT.md` (god nodes, communautés) plutôt que parcourir le repo
  - Après de gros changements : `/graphify . --update` (code seul = AST, gratuit). Ne pas relancer l'extraction des docs/images sans demande (coûte des sous-agents)
  - Si absent : `uv tool install graphifyy` puis `/graphify .` en mode code seul
- **Une tâche = une conversation** : à la fin d'une tâche (PR fusionnée), plan coché et reprise notée dans la mémoire si besoin, puis Claude propose `/clear` avant la suivante. Rien d'important ne doit vivre seulement dans le contexte
- Lire des extraits ciblés (Grep, `offset`/`limit`) plutôt que des fichiers entiers ; pas d'agent Explore quand `graphify query` suffit ; un seul passage `/relire` par PR sauf correctif
- **Ponytail** (actif par défaut, niveau `full`) : plus petit diff complet, réutiliser l'existant, pas de code « pour plus tard ». `/ponytail-review` avant une PR, `/ponytail-audit` pour chercher le code mort, `/ponytail-debt` pour lister les `shortcut:`

## Vidéos promo (TikTok, Reels, Shorts)

- Tout se passe sur la branche **`promo/memes`**, dans le worktree `C:\Users\Teamr\Documents\GitHub\ZIK-memes`, dossier `promo/montage/` (Remotion). Jamais de code promo sur `master` ni `develop`
- Suivre le skill Claude **`zik-montage`** : direction artistique, musiques validées, catalogue des formats déjà faits, méthode de rendu
- Une musique différente par vidéo (sons FR viraux ou connus), validée par l'utilisateur, ajoutée dans TikTok et jamais incrustée dans la vidéo à poster
- Prises de vue : pages publiques en lecture seule sur la prod, parties uniquement sur le staging ou en local derrière la passerelle en lecture seule (`scripts/gateway.mjs`)

## MCPs disponibles

- **Supabase** : inspecter la base. Écritures et migrations uniquement sur le staging, via `/migration`
- **Railway** : lire logs, métriques, déploiements. Réglages `[PROD]` selon les règles générales (jamais de déploiement manuel)
- **Claude in Chrome** : réglages de dashboard sans API (Supabase, Railway), vérification des salons avant une mise en prod, contrôles visuels
- **Stripe** : système de paiement (abonnements, factures), mode test hors prod
- **Notion** : tâches et doc projet
- **fuzzy-toolkit** (`.mcp.json`, en mémoire, sans réseau) : score brut du moteur (`compare`) pour explorer un réglage. Il n'applique pas les règles de `socket/scoring.js` : seul `gradeGuess`, par un test, dit si une réponse passe

## Comparaison approximative : fuzzy-toolkit

Toute comparaison tolérante (fautes, accents, casse, ordre des mots, espaces, nombres en lettres) passe par `fuzzy-toolkit` (librairie de Théo, ex `guess-rater`), jamais par une autre librairie ni un Levenshtein maison.

- Un seul point d'entrée : `src/lib/shared/fuzzy.js` (`similarity`, `partialSimilarity`, `levenshtein`, `findParts`, `fuzzyFilter`). On n'importe pas `fuzzy-toolkit` ailleurs ; un besoin nouveau = une fonction de plus dans ce fichier
- Version figée dans `package.json` : une montée de version se prouve par les tests du score et du filtre (un preset peut changer entre deux mineures)
- Le score des réponses (`socket/scoring.js`) touche chaque soirée : tout changement de réglage (seuil, `preset`, options) se prouve par des tests sur de vraies réponses
- Scores de 0 à 100, jamais de 0 à 1 : `similarity(a, b) >= 80`. `threshold` aussi en 0-100
- Options toujours en objet en dernier argument ; objets = `keys` obligatoire ; presets `music`, `search`, `strict`
- Référence : `node_modules/fuzzy-toolkit/llms.txt` (court), `llms-full.txt` (tout). Ne pas relancer `npx fuzzy-toolkit ai-setup` : il ajoute un bloc générique qui contredit ces règles
