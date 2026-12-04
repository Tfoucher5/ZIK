# Le moteur de ZIK : audit, état de l'art et architecture cible

Étude du 04/12/2026, demandée par Théo : « transformer le moteur de ZIK en un cœur parfaitement structuré, à la pointe, infaillible, extensible, où l'on voit tous les éléments fonctionner et communiquer ». Proposition à valider, aucun code changé.

Méthode : un audit à froid du code de `develop` par un agent qui ne connaissait pas le projet, et trois recherches web indépendantes (versions relevées le 04/12/2026). Les quatre rapports complets, avec fichier:ligne et sources, sont en annexe :

- [Audit à froid du moteur](2026-12-04-annexes/audit-moteur.md)
- [Temps réel, machines à états, event sourcing, frameworks de jeu](2026-12-04-annexes/recherche-temps-reel.md)
- [Contrats typés, tests, qualité continue, développement par agents](2026-12-04-annexes/recherche-fiabilite-tests.md)
- [Observabilité, vue vivante, PWA et navigateurs](2026-12-04-annexes/recherche-observabilite-pwa.md)

## En une page

**Le verdict franc** : il n'existe pas de framework ou de techno miracle à adopter pour ZIK, et une réécriture serait la pire idée possible pour un produit joué en public chaque soir. Les fondations sont bonnes (validation `safe()`, serveur seul maître, chrono par heure de fin, téléphones sans média ni réponse, instantané et reprise, tenue à 2 000 joueurs). Ce qui rend le moteur fragile et difficile à étendre, c'est sa **forme**, pas ses outils :

1. **La machine à états est implicite.** Le serveur ne connaît que 4 phases (`lobby`, `round`, `summary`, `gameover`) plus 6 drapeaux (`_starting`, `_resolving`, `paused`, `buzzer`, `videoOutage`, `restored`) testés par 52 `if` dispersés. Les bugs vus en soirée naissent dans les combinaisons non prévues (exemple trouvé par l'audit : une pause pendant la recherche du média laisse la musique jouer sur la TV, puis arme un minuteur en double).
2. **Tout le monde modifie l'état directement.** 17 des 28 fichiers de `salon/` écrivent dans `salonRooms[code]`, une trentaine de champs de `game` naissent hors de `rooms.js`, 12 sortes de minuteurs sont effacées à la main dans 5 listes différentes.
3. **Le contrat client/serveur n'existe que dans les têtes.** Environ 83 noms d'événements `salon_*` en chaînes libres côté serveur, 93 côté client, aucun type, un événement déjà orphelin.
4. **On ne peut pas reconstituer une soirée.** Un journal de 30 lignes en mémoire, 14 `console.*` dans `salon/` : une plainte du lendemain ne se rejoue pas.

**La cible** : un **noyau de salon** pur et explicite (une table des phases, des commandes, des événements, des effets décrits comme des données), enveloppé d'une coquille qui fait les entrées-sorties (Socket.io, Postgres, minuteurs). Autour : un protocole partagé, une horloge injectable, un journal d'événements par soirée, et un « cœur visible » utile (page `/admin/coeur` + accès en lecture seule pour Claude). Tout en JavaScript, par petites PR, sans arrêter les soirées.

**Ce que je déconseille**, même si c'est à la mode : migrer vers XState maintenant (la v6 arrive avec un format incompatible), Colyseus ou un framework de salles, TypeScript d'un bloc, Effect, une plateforme d'observabilité (Grafana, SigNoz, Sentry auto-hébergé), un graphe animé des composants, WebTransport. Raisons détaillées plus bas.

**Urgent, hors de cette proposition** : l'audit a trouvé un défaut critique de contrôle des droits de régie. Il est traité à part en hotfix (détails volontairement absents de ce document, le dépôt est public). Deux bugs de soirée aussi, à corriger sans attendre la refonte : la pause pendant la recherche du média, et la revanche en pleine partie (déjà dans `a-trancher.md`).

## 1. Ce que dit l'audit à froid

Les dix risques, classés par impact sur une soirée en public (détails et lignes dans l'annexe) :

| #   | Risque                                                                                                          | Ce que ça fait en soirée                                               |
| --- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 1   | Droits de régie (traité en hotfix)                                                                              | critique                                                               |
| 2   | Pause pendant la recherche du média (`rounds.js:199-210`, `timers.js:144`)                                      | la musique joue alors que tout le monde voit « pause », chrono double  |
| 3   | Revanche en pleine partie (`control.js:247-291`)                                                                | scores perdus pour la soirée, partie jamais fermée en base             |
| 4   | Deux copies de `snapshot.js` en prod (`server.js` et le build SvelteKit chargent chacun la leur, `state.js:15`) | un salon fermé peut renaître par `GET /api/salon`                      |
| 5   | Instantané sauvé seulement aux changements de phase (11 appels)                                                 | après un crash : pause de l'animateur et corrections de points perdues |
| 6   | `safe()` rejette en silence sans appeler l'accusé de réception                                                  | un bouton reste « en attente » sans que personne ne le voie            |
| 7   | Machine à états implicite (4 phases × 6 drapeaux)                                                               | cause racine de 2 et 3, chaque fonction nouvelle ajoute des trous      |
| 8   | Minuteurs effacés à la main dans 5 listes                                                                       | minuteurs doubles ou orphelins à chaque ajout                          |
| 9   | Observabilité trop pauvre pour un post-mortem                                                                   | impossible de dire au client ce qui s'est passé                        |
| 10  | Pas de contrat ni de types (0 JSDoc dans `socket/`, pas de `checkJs`)                                           | la dérive entre serveur et écrans ne se voit qu'en soirée              |

À garder tel quel : `safe()` et le test d'entrées hostiles, le chrono par heure de fin, les salles séparées par rôle, l'instantané (manche coupée rejouée, titres reliés par index), les générations `gen` et le verrou `_resolving`, la panne vidéo gérée comme un état, la diffusion regroupée qui tient 2 000 joueurs, les fichiers courts.

Sur l'extensibilité : il n'y a pas d'abstraction « type de manche ». `answerMode` apparaît dans 32 fichiers, un nouveau mode de réponse en touche environ 18, et la manche `flash` n'est garantie que par l'écran TV. Le salon et le jeu en ligne sont deux moteurs aux modèles différents qui ne partagent que `safe.js` et `scoring.js`.

## 2. L'état de l'art, trié

| Sujet                          | Ce qui se fait de mieux fin 2026                                                    | Pour ZIK                                                                                                                                                               |
| ------------------------------ | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Machines à états               | XState 5.33 stable, v6 en bêta (instantanés incompatibles, délais enfin persistés)  | **Prendre l'idée, pas la lib** : table de phases maison, traduisible en XState v6 en quelques heures le jour où on veut son visualiseur                                |
| Modèle d'exécution             | Un acteur par salle (Durable Objects, Rivet, Colyseus) : file de messages, un à un  | **Oui** : un `SalonActor` par salon, seul à toucher son état                                                                                                           |
| Journal d'événements           | Commandes → événements → réducteur pur, journal dans Postgres (style Temporal)      | **Oui, version légère** : table `salon.events` écrite par lots (pas une écriture par réponse, leçon du 05/11). Emmett : non (0.x, TypeScript, migre son propre schéma) |
| Frameworks de salles           | Colyseus 0.18, PartyServer, Liveblocks, Rivet 3, Nakama                             | **Ne pas migrer** : quotas (Cloudflare, Liveblocks), réécriture totale (Colyseus). On emprunte le cycle de reconnexion de Colyseus. Rivet à surveiller                 |
| Transport                      | Socket.io 4.8.4 (pas de v5 annoncée), WebTransport Baseline depuis Safari 26.4      | **Garder Socket.io.** Ajouter un numéro de séquence par salon et une resynchronisation par rôle. WebTransport : UDP filtré dans les bars, vieux iPhone, pas avant 2028 |
| Horloge                        | Échéances stockées comme heures (alarmes DO, `snapshot.timers` XState v6)           | **Oui** : horloge injectable, minuteurs `{ type, dueAt }` dans l'état, réarmés à la restauration                                                                       |
| Contrats typés                 | TypeScript 7 natif (juillet 2026), Standard Schema, Zod 4, Valibot                  | **Pas de migration TS.** Un registre des événements partagé + JSDoc + `checkJs` progressif. Le validateur maison reste, il expose l'interface Standard Schema          |
| Tests                          | Property-based / model-based (fast-check 4.11), simulation déterministe, Stryker 10 | **Oui** : test de modèle du salon (suites de commandes au hasard, crash et reprise compris). C'est le vrai pas vers « infaillible »                                    |
| Programmation fonctionnelle    | Effect 4.0 stable                                                                   | **Non** : pensé pour TypeScript, change toute l'écriture du moteur                                                                                                     |
| Observabilité                  | OpenTelemetry, tracing Railway (traces seules, 1 000 spans / 10 s), pino 10         | **Pas de plateforme.** Journal d'événements + logs structurés avec `{salon, manche}`. Tracing Railway échantillonné sur le staging, à mesurer                          |
| « Vue vivante »                | Stately Inspector (service hébergé), Socket.io Admin UI (abandonné depuis 2022)     | **Maison** : page `/admin/coeur` branchée sur le journal du noyau                                                                                                      |
| Introspection par agents       | Serveurs MCP internes en lecture seule (OWASP MCP Cheat Sheet)                      | **Oui**, en lecture seule, sur le staging d'abord, pseudos traités comme texte non fiable                                                                              |
| Écrans en soirée (navigateurs) | Wake Lock sur iOS 18.4+, bfcache qui coupe les WebSockets (Chrome 148)              | **Oui, vite** : Wake Lock, `pageshow`, « toucher pour reprendre le son »                                                                                               |

## 3. L'architecture cible

```mermaid
flowchart LR
  subgraph Ecrans
    TV[TV] & R[Régie] & T[Téléphones]
  end
  subgraph Coquille["Coquille (entrées-sorties)"]
    P[Protocole partagé<br/>validation + types]
    A[SalonActor<br/>file de commandes]
    X[Exécuteur d'effets<br/>émissions, minuteurs, base]
  end
  subgraph Noyau["Noyau pur (aucun import de socket, base ni Date)"]
    M[Table des phases]
    K[Commandes → événements]
    D[Types de manche<br/>registre]
  end
  J[(Journal salon.events<br/>+ instantané)]
  V[/admin/coeur<br/>MCP lecture seule/]
  Ecrans -- commande + cmdId --> P --> A --> K
  K --> M & D
  K -- état + événements + effets --> A --> X
  X -- vues par rôle --> Ecrans
  A -- par lots --> J
  J --> V
```

### Le noyau (`src/lib/shared/salon/` ou `src/lib/server/salon-core/`)

Une fonction pure par commande : `(état, commande, maintenant, aléa) → { état, événements, effets }`. Elle n'importe ni Socket.io, ni Supabase, ni `Date`, ni `Math.random`. Conséquences : une partie entière se joue dans un test en quelques millisecondes, sans réseau ni faux minuteurs.

- **Table des phases explicite**, la source de vérité unique : `lobby → starting → resolving → round → summary → gameover`, plus les états orthogonaux `paused` et `videoOutage`. Toute commande non prévue dans la phase courante est refusée et journalisée, au lieu de tomber dans un `if` oublié. Le risque 2 (pause pendant `resolving`) devient une ligne du tableau, testée.
- **Forme de l'état déclarée** en un seul endroit (JSDoc `@typedef`), sérialisable par construction : plus de champ qui naît par mutation dans un autre fichier.
- **Minuteurs = données** : `timers: [{ type: "roundEnd", dueAt }]` dans l'état. L'exécuteur les arme ; à la restauration il les réarme depuis `dueAt`. Les 5 listes d'effacement disparaissent.
- **Registre des types de manche** (`defineRoundType({ id, start, onAnswer, end, phoneView, screenView })`) pour `double`, `sprint`, `flash`, le buzzer, le QCM. À introduire avec le prochain type de manche, pas avant (pas de code pour plus tard). La règle « le téléphone ne reçoit jamais le média » devient un test automatique appliqué à chaque type.

### La coquille

- **`SalonActor`** : une instance par salon, une file de commandes traitées une par une (y compris quand un effet attend la base), seul objet qui touche l'état. Un handler Socket.io ne fait plus que : valider, construire la commande, `actor.dispatch(cmd)`.
- **Commandes idempotentes** : chaque commande d'un écran porte un `cmdId`, réponse par `emitWithAck`, renvoi sûr avec le même `cmdId`. Un rejet de validation répond `{ ok: false, code }` au lieu du silence (risque 6).
- **Supervision par salon** : une exception dans le noyau d'un salon recrée ce salon depuis son instantané et son journal, sans toucher aux autres soirées.
- **Reprise réseau** : un `seq` par salon dans chaque message, et `salon:sync` par rôle quand un écran voit un trou. La reprise intégrée de Socket.io (`connectionStateRecovery`) peut s'ajouter, mais elle ne survit pas à un redémarrage : elle complète, ne remplace pas.
- **Un seul chargement des modules** : régler les deux copies de `snapshot.js` (risque 4) en faisant passer l'état partagé par `globalThis` ou en ne chargeant le moteur qu'une fois.

### Le protocole (`src/lib/shared/protocol/`)

Un registre unique : nom de l'événement, sens, rôle autorisé, schéma du payload. Il produit la validation de `safe()`, les types JSDoc pour le serveur et les écrans, la liste des événements pour l'attaque automatique d'entrées hostiles, et un **numéro de protocole** envoyé à la connexion : un téléphone resté sur une vieille version se recharge entre deux manches au lieu de casser en silence. Un événement orphelin (émis mais jamais écouté) devient une erreur de CI.

### Le journal et le « cœur visible »

- **Journal** : chaque événement du noyau va dans un anneau en mémoire par salon et, par lots (environ 1 s et à chaque changement de phase), dans `salon.events (salon_code, seq, type, payload, at)`, sans média ni réponse en clair pour un rôle qui ne doit pas les voir. Rétention courte (30 jours, comme `ops.*`), purge par le serveur.
- **Rejeu** : `scripts/rejouer-soiree.mjs <code>` reconstruit une soirée dans un test Vitest. Une plainte client devient un test de régression tiré de la vraie soirée.
- **Logs structurés** (pino) avec `{ salon, manche, rôle }` portés par `AsyncLocalStorage`.
- **`/admin/coeur`** : ce que Théo imagine, en version utile. Pour chaque salon ouvert : la table des phases avec la phase courante allumée, le fil des événements en direct, les minuteurs en attente et leur échéance, les écrans connectés par rôle, le décalage de la boucle d'événements, les sondes, et un bouton « rejouer jusqu'ici ». Ce n'est pas un graphe animé de modules (joli une fois, inutile ensuite) : c'est ce qu'on regarde quand un client appelle pendant sa soirée.
- **MCP interne en lecture seule** : les mêmes données exposées à Claude (état d'un salon, journal, sondes), sur le staging d'abord, jamais d'écriture, pseudos et messages traités comme texte non fiable. Claude débogue alors sur des faits au lieu de lire 28 fichiers.

### Les écrans (navigateurs)

Le service worker sans cache est le bon choix, à garder. Il manque : Wake Lock (iOS 18.4+) sur la TV et les téléphones, `pageshow` (`persisted`) pour reconnecter après le bfcache, « toucher pour reprendre le son » quand l'autoplay est bloqué, erreurs client complétées (`unhandledrejection`, version, code de salon). Le plein écran reste impossible sur iPhone, Web Push iOS seulement en web app installée.

## 4. Chemin de migration

Principe : jamais de grand soir. Chaque étape est une PR testée qui laisse ZIK jouable, passe par `develop`, le staging et le scénario salon, et respecte le gel du jeudi 18 h au dimanche 2 h. Les étapes 0 et 1 rapportent seules ; on peut s'arrêter après n'importe quelle étape.

| Étape             | Contenu                                                                                                                                                                                                                                              | Effort estimé  | Chiffre de la vision                              |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------- |
| **0. Urgences**   | Hotfix des droits de régie. Pause pendant la recherche du média. Revanche en pleine partie (selon la décision de `a-trancher.md`). Deux copies de `snapshot.js`. `safe()` qui répond au lieu de se taire                                             | 2 à 3 jours    | soirées réussies                                  |
| **1. Garde-fous** | Hooks Claude Code (lint après modification, blocage des migrations appliquées et des seuils de couverture). CI : `knip` (code mort), `max-lines` 300, frontières d'imports (`fuzzy-toolkit` seulement via `fuzzy.js`…). Wake Lock et `pageshow`      | 2 jours        | soirées réussies                                  |
| **2. Contrat**    | Registre `shared/protocol/`, numéro de protocole, attaque automatique de chaque handler depuis le registre, `@ts-check` progressif sur `server/` et `shared/`, types Supabase générés et vérifiés en CI                                              | 4 à 6 jours    | soirées réussies                                  |
| **3. Noyau**      | Horloge et aléa injectés. Forme de l'état déclarée. Minuteurs en `dueAt`. `SalonActor` et table des phases, migrés module par module (`rounds`, `timers`, `answers`, `buzzer`, puis `control`). Test de modèle fast-check (crash et reprise compris) | 2 à 3 semaines | soirées réussies                                  |
| **4. Voir**       | Journal `salon.events` par lots (migration + RLS), rejeu en test, pino, `/admin/coeur`, MCP lecture seule sur le staging                                                                                                                             | 1,5 semaine    | soirées réussies, organisateurs fidèles (support) |
| **5. Étendre**    | Registre des types de manche, introduit avec le prochain type de manche voulu. Stryker la nuit sur score, `safe()`, chronos et instantané                                                                                                            | selon besoin   | fun, organisateurs fidèles                        |

Le jeu en ligne (`game/`) n'est pas migré : la vision le maintient sans nouveau chantier jusqu'en mai 2027. Il profite seulement des étapes 1 et 2.

**Échéances externes à ne pas rater** : Node 22 arrive en fin de vie le 30/04/2027, le passage à Node 24 est à prévoir au premier semestre 2027 (date issue du calendrier habituel de Node, à confirmer). XState v6 et Rivet : à réévaluer quand ils sortent en stable, sans rien changer d'ici là.

## 5. Ce que « infaillible » veut dire ici

Rien n'est infaillible, et promettre l'inverse ferait prendre de mauvaises décisions. La cible réaliste, mesurable :

- **Aucune combinaison d'actions** (pause, buzz, revanche, coupure, redémarrage, dans n'importe quel ordre) ne mène à un état interdit : prouvé par le test de modèle, qui joue des milliers de soirées au hasard à chaque CI.
- **Aucun crash ne coûte plus de quelques secondes** de soirée : prouvé par les tests de crash et reprise du même test de modèle, et par le scénario Playwright.
- **Toute soirée se rejoue** à partir de son journal : une plainte devient un test.
- **Toute dérive de contrat** entre serveur et écrans casse la CI, pas la soirée.

Ce qui reste hors de portée du code : le Wi-Fi saturé d'un bar, YouTube qui bloque une IP, un iPhone qui coupe le son. Ceux-là se traitent par des états d'erreur clairs à l'écran (déjà commencé avec « On retourne le disque ») et par la surveillance.

## 6. Décisions à prendre par Théo

1. Valider la cible (noyau pur + acteur + protocole + journal + `/admin/coeur`) et l'ordre des étapes, ou demander une autre voie.
2. Autoriser l'étape 0 tout de suite (corrections, aucun changement visible).
3. Pour l'étape 4, le journal `salon.events` stocke les pseudos des joueurs pendant 30 jours : à mentionner dans la politique de confidentialité (à faire relire par l'agent `juridique`).
