# Audit à froid de l'architecture du moteur ZIK (branche develop, 04/12/2026)

Périmètre lu : `src/lib/server/socket/salon/` (28 fichiers, 4 054 lignes), `socket/game/` (16 fichiers, 2 374 lignes), `safe.js`, `scoring.js`, `state.js`, `server.js`, le client salon (`src/lib/components/salon/`, 72 `.svelte` et 4 329 lignes de `.js`), les tests et `e2e/`. Constats tirés du code, avec fichier:ligne.

## 1. Modèle d'état

**Représentation.** Un salon est un objet JS mutable rangé dans `globalThis.__zik_salonRooms[code]` (`state.js:8,22`). Il est créé dans `rooms.js:72-101` avec 18 champs dans `game`. Une trentaine d'autres apparaissent plus tard, par mutation, dans d'autres fichiers : `endsAt`, `gen`, `special`, `buzzer`, `videoOutage`, `skipStreak`, `dbGameId`, `mediaCheck` (`media.js:96`), `prefetchedRound`, `restored`, `remainingMs`, `pausedAt`, `timerMax`, `_break`, `_starting`, `_resolving`… Aucun endroit ne décrit la forme complète de l'état.

**Qui mute.** Les champs `game.*` et `salon.*` sont écrits dans 17 des 28 fichiers de `salon/`, dans 2 services et dans 2 routes (grep `game.x =`). Les points d'entrée sont nombreux : 38 handlers Socket.io, les routes HTTP (`api/salon/+server.js` appelle `createSalonRoom` et `changeSalonPlaylists`), les actions admin (`admin.js:90-133` : `supportPause`, `supportSkip`, `supportSettings`…) et les rappels de minuteurs. Aucun réducteur ni fonction `dispatch` unique : chaque fonction lit `salonRooms[code]` puis modifie l'objet.

**Phases réelles.** Le serveur ne connaît que 4 valeurs de `game.phase` :

- `lobby` (`rooms.js:84`)
- `round` (`rounds.js:210`)
- `summary` (`rounds.js:100` et `snapshot.js:129`)
- `gameover` (`rounds.js:59`)

`starting` n'existe pas côté serveur. Le téléphone l'invente à la réception de `salon_game_starting` (`playerEvents.js:25`), et la régie la recalcule de son côté (`regie/onglets.js:18`). Le vrai état est un produit cartésien de `phase` et de drapeaux implicites :

- `_starting` : décompte de départ (`timers.js:172`)
- `_resolving` : recherche du média, pendant que la phase reste `summary`, `lobby` ou `gameover` (`rounds.js:164,189-197`)
- `paused`, `buzzer`, `videoOutage`, `restored`
- `breakTimer` armé ou non

Les transitions sont des `if` dispersés : 52 tests de phase dans `salon/`, dont 11 `phase !== "round"`, 7 `=== "summary"` et 6 `=== "lobby"`.

**Transitions mal gardées :**

- `endRound` (`rounds.js:93`) ne vérifie pas la phase et lit `track.cover` sans garde (`rounds.js:122`). Aujourd'hui, tous les appelants gardent eux-mêmes (`control.js:56`, `rounds.js:33`, `buzzer.js:35`), mais rien ne protège un futur appelant.
- `startNextRound` repasse en `round` après l'`await resolveMedia` sans regarder `game.paused` (`rounds.js:199-210`). Une pause demandée pendant la recherche du média (phase `summary`, `pauseGame` l'accepte, `timers.js:105`) donne une manche émise à la TV, donc une musique qui joue, avec un état « en pause ». À la reprise, `resumeGame` arme un second `musicReadyTimer` sans effacer le premier (`timers.js:144`).
- `salon_restart` depuis `summary`, c'est-à-dire en pleine partie (`control.js:247-291`), remet les scores à zéro (`resetStats`) puis appelle `recordSalonGameStart`, qui écrase `dbGameId` (`persist.js:10`). Il n'y a pas de `recordSalonGameEnd` : la ligne `play.games` reste sans `ended_at`, les scores ne partent ni dans `salon_players` ni dans le classement de soirée (`p.night` n'est incrémenté que dans `finishGame`, `rounds.js:62-65`). Le CLAUDE.md exige pourtant que le score d'une partie compte dans le classement de soirée.
- **Autorisation (critique).** Un défaut de contrôle des droits de régie a été trouvé. Détails retirés de ce document public : il est corrigé à part, en hotfix, avec son test.

## 2. Minuteurs

On compte 12 sortes de minuteurs, tous rangés dans l'état mutable : `game.interval`, `breakTimer`, `musicReadyTimer`, `outageTimer`, `salon._cleanupTimer`, `_hostDcTimer`, `_ctrlLeaveTimer`, `player._dcTimer`, les fenêtres de `coalesce` (`players.js:146`, non stockées donc non annulables), `media.js:56`, `tracks.js:132`, et la reprise après redémarrage (`snapshot.js:153`). L'effacement est écrit à la main, à 5 endroits différents, chacun avec sa propre liste :

- `finishGame` (`rounds.js:50-57`)
- `cleanupNow` (`timers.js:38-45`, la seule liste complète)
- `scheduleCleanup` (`timers.js:24-27`, oublie `outageTimer`)
- `freezeAndSaveAll` (`snapshot.js:215-221`)
- `salon_restart` (`control.js:261-264`, oublie `musicReadyTimer` et `outageTimer`, ce dernier étant ensuite effacé par `clearOutage`)

Garde-fous qui existent bien : `gen` (7 usages) et l'identité `salonRooms[code] !== salon` pour les recherches de média périmées (`rounds.js:183-186`), `outage.js:37`, `leave.js:35`, et le chrono calculé depuis `endsAt` plutôt que décrémenté (`timers.js:97-101`).

Risques :

- **Doublons possibles.** `runTimer` écrase `game.interval` sans `clearInterval` (`timers.js:98`). Seule la garde de `startTimer` (`timers.js:56-59`) et le fait que `pauseGame` remet `interval` à `null` évitent deux intervalles. `resumeGame` ré-arme `musicReadyTimer` sans `clearTimeout` (`timers.js:144`).
- **Orphelins.** Les rappels capturent `game` par fermeture (`timers.js:97`, `173`). Si le salon est supprimé puis repris depuis l'instantané, un rappel oublié agit sur l'ancien objet : sans effet visible, mais sans garantie non plus.
- **Après instantané,** aucun minuteur n'est restauré tel quel. `reviveSalon` remet tout à `null` (`snapshot.js:110-118`) et reconstruit un état sûr : manche coupée rejouée, phase `summary`, reprise à 5 s. C'est sain, mais les décomptes `_starting` et `_break` sont perdus. Exemple : SIGTERM pendant le décompte d'une revanche, après que `control.js:276-279` a vidé `history`. Le salon revient en `gameover` avec un historique vide et aucun redémarrage automatique (`snapshot.js:132` ne traite que `summary`), et l'hôte doit relancer.

## 3. Contrat client/serveur

- **38 événements client → serveur dans `salon/`** (39 avec `disconnect`), plus 6 dans `game/` et `presence:hello`.
- **Environ 83 noms `salon_*` littéraux côté serveur et 93 côté client.** Il n'y a ni module de protocole partagé, ni types, ni constantes : les noms sont des chaînes répétées, entre guillemets doubles côté serveur et simples côté client.
- **Dérive déjà présente.**
  - `salon_reclaim_pending` est émis par le serveur (`reclaim.js:79`) et n'est écouté par aucun client.
  - Les noms qui n'existent que côté client sont soit des clés de stockage (`salon_auto_resume`, `resume.js:37`), soit des émissions d'autres couches (`salon_server_restart` depuis `server.js:94`, `salon_skip` et `salon_notice_on` depuis les routes admin). Un grep ne sait pas distinguer un nom d'événement d'une clé de stockage.
- **Payloads.** Les entrées passent par `safe.js` : des validateurs maison (`str`, `key`, `int`, `num`, `bool`, `optional`, `object`), vérifiés champ par champ (`safe.js:31-45`). C'est sobre et efficace contre les entrées hostiles. Limites :
  - `object()` laisse passer n'importe quel patch de réglages (`control.js:102`) : la validation réelle est dispersée dans `applySettings` (`rooms.js:198-266`).
  - Les sorties serveur → client ne sont jamais décrites ni validées.
  - Les vues d'arrivée sont construites à la main, en 3 endroits : `salon_host_joined` (`join.js:78`), `salon_control_joined` (`join.js:130`), `reconnectView` (`phoneView.js:114`). Chaque nouveau champ d'état doit être ajouté à la main dans chacune.
- **Rejet silencieux.** Un payload invalide est jeté sans log, sans compteur et sans appel de l'`ack` (`safe.js:50`). Un client qui attend l'accusé (par exemple `salon_submit_choice` ou `salon_queue_leave`) reste en attente. Une exception dans un handler est seulement journalisée (`safe.js:53-54`) : l'état déjà muté à moitié reste tel quel, sans retour arrière ni `ack`.
- **Test de contrat.** `hostile.test.js:199-238` rejoue de « vrais payloads clients », mais ils sont recopiés à la main dans le test, pas extraits du client : la dérive reste possible.
- **Cohérence client.** Chaque client (téléphone, TV, régie) reconstruit sa propre machine d'état à partir des événements : 110 `socket.on` dans `components/salon`, et 3 classes d'état (`salonHost.svelte.js` 256 lignes, `salonRegie.svelte.js` 236, `salonPlayer.svelte.js` 299). C'est un modèle hybride : une photo complète à l'arrivée, puis des deltas. Un événement manqué n'est rattrapé qu'à la reconnexion suivante. Il n'y a ni numéro de version d'état ni resynchronisation.

## 4. Couplage

- **Tout passe par `(code, io)` et le global.** Les fonctions métier relisent `salonRooms[code]` et émettent directement sur `io` (par exemple `endRound(code, reason, io)` émet via `emitRoundEnd` et sauvegarde via `saveSnapshot`). Les règles, le transport, la persistance et les minuteurs sont mêlés dans les mêmes fonctions : `rounds.js` importe 15 modules, dont Supabase (via `persist` et `snapshot`), les alertes, YouTube et Deezer (via `media`).
- **Cycles d'import.** `timers ↔ rounds` (`timers.js:2`, `rounds.js:30`), `timers ↔ snapshot` (`timers.js:5`, `snapshot.js:5`), `leave → timers → snapshot → leave` (`snapshot.js:4`).
- **Deux copies des modules en production.** `state.js:15-16` le reconnaît : `server.js` charge les sources, le build SvelteKit charge sa propre copie. L'état partagé est sur `globalThis`, mais les variables de module de `snapshot.js` ne le sont pas : `stopping` (`:175`), `closing` (`:234`) et `pending` (`:260`). Conséquences :
  - `GET /api/salon` appelle `restoreSalon` dans la copie SvelteKit (`api/salon/+server.js:7,121`). Elle ne voit ni le `closing` de la copie socket, et peut donc faire renaître un salon dont l'effacement est en cours, ni le `pending`, et peut donc lancer deux lectures.
  - Une écriture déclenchée par HTTP ou par l'admin pendant les 5 s de gel du SIGTERM n'est pas bloquée par `stopping`.
- **Tester une partie sans socket ?** Partiellement. Les tests utilisent un faux `io` qui capture les émissions (`salonHarness.js:12-35`) et appellent directement les handlers. Mais il faut moquer Supabase : `vi.mock("../../../config.js")` apparaît 28 fois, `snapshot.js` 21 fois, Deezer 21 fois, `game/audio.js` 18 fois. Il n'existe pas de noyau pur du type `(état, commande, maintenant) → (nouvel état, effets)` testable sans moquerie.

## 5. Extensibilité : ajouter un type de manche

Il n'y a pas d'abstraction « type de manche ». Deux axes coexistent :

- **`answerMode`** (`multiple`, `free`, `buzzer`) : 12 branches dans 7 fichiers serveur (`rooms.js` ×7, `rounds.js` ×5, `answers.js`, `buzzer.js`, `phoneView.js` ×2, `join.js`, `persist.js`, `admin.js`). Le mot apparaît dans 32 fichiers hors tests au total.
- **`special`** (`double`, `flash`, `sprint`) : le registre `salonOptions.js:15-22` ne contient que des libellés. Le comportement est éparpillé :
  - `double` : `specials.js:16`, utilisé dans `answers.js:176` et `buzzer.js:52`
  - `sprint` : `timers.js:61-63`
  - `flash` : coupure faite par le client TV (`hostEvents.js:178-182`) et masquage côté serveur (`tracks.js:188`). La règle « la musique s'arrête à 5 s » n'est donc pas garantie par le serveur.

Estimation pour un nouveau mode de réponse, par exemple « lyrics » :

- serveur : `rooms.js` (création et liste blanche), `rounds.js` (`checkEveryoneDone`, `endRound`, `startNextRound`), `answers.js` ou un nouveau fichier, `phoneView.js`, `join.js` (3 vues), `persist.js`, `index.js`, `scoring.js`, soit 8 à 9 fichiers
- client : setup, `TabSettings`, `RoundPlay`, `playerRound`, `hostEvents`, `HostCenter`, `regieEvents`, `onglets`, soit 8 à 10 fichiers
- au total, **environ 18 fichiers**, avec des tests dans chacun.

Pour une nouvelle manche spéciale : 32 fichiers mentionnent les spéciales, et 6 à 10 doivent changer, marketing compris.

## 6. Deux moteurs : salon/ et game/

Ce sont deux moteurs distincts aux modèles différents :

- `game/` pilote avec des booléens (`isActive`, `isPaused`, `isSyncWaiting`) et un chrono décrémenté (`game/rounds.js:107-118` : `game.timer--` et `timer_update` envoyé chaque seconde, donc une dérive si un tic arrive en retard).
- `salon/` pilote avec `phase` et une heure de fin (`timers.js:89-101`).

Ils partagent seulement `safe.js`, `scoring.js` (`makeChoices`, `calcQcmPoints`, `gradeGuess`) et `calcSpeedBonus`. `salon/media.js:5` importe `validPreviewUrl` depuis `game/audio.js` : le cœur du produit dépend du moteur « maintenu seulement ». Les deux moteurs enregistrent leurs handlers sur chaque connexion (`server.js:79-81`). `startNextRound`, `endRound`, `finishGame`, `startTimer` et `resetRoundFlags` existent en double avec des sémantiques différentes. Vu la vision (le jeu en ligne est gelé jusqu'en mai 2027), fusionner les deux n'est pas prioritaire. Il faut en revanche couper la dépendance de `salon` vers `game` et ne rien mutualiser de nouveau par copier-coller.

## 7. Observabilité

- **Journaux.** 14 appels `console.*` seulement dans tout `salon/`, en texte libre, sans code de salon systématique ni identifiant de partie. `console.error` et `console.warn` sont détournés vers un anneau mémoire de 300 entrées (`server.js:31-40`, `state.js:44-53`), regroupé ensuite dans `ops.errors` (`errorJournal.js`).
- **Journal de salon.** 30 lignes en mémoire, hors instantané (`journal.js:1-9`), 13 appels à `note()`. Il est perdu au redémarrage et à la fermeture du salon.
- **Métriques.** Pour le salon, `noteEvent` ne compte que `snapshot_failed` ; `noteMediaMiss` compte les titres injouables. Rien sur la latence des événements, le nombre de joueurs connectés au fil du temps, les payloads rejetés par `safe` (rejet silencieux, `safe.js:50`), les reprises d'instantané, les pauses, les buzz…
- **Après coup,** il ne reste d'une soirée que `play.games` (début, fin, nombre de joueurs, manches jouées) et `salon.salon_players` (score final). On ne peut pas rejouer ni chronologier une soirée qui a mal tourné.
- **En direct,** l'admin voit un état reconstruit (`admin.js:26-88`) et le journal de 30 lignes. Il n'existe ni flux d'événements typé, ni trace par commande.
- `uncaughtException` est avalé et le process continue (`server.js:43-48`). Choix assumé pour ne pas perdre les salons, mais l'état peut rester à moitié muté, sans signal autre qu'une ligne de journal.

## 8. Sérialisation et instantané

Points forts : copie de surface, champs `_` exclus par convention (`snapshot.js:37-38`), liste `SKIP` des minuteurs, titres reliés par index pour garder l'identité (`snapshot.js:48-59, 85-104`), ligne de titres séparée et réécrite seulement quand elle change, écritures à la file, effacement après les écritures en vol, SIGTERM borné à 5 s.

Ce qui est perdu ou recalculé :

- **Tout ce qui commence par `_` :**
  - `_journal`, `_starting`, `_break`, `_resolving`, `_coalesce`, `_reclaims`
  - par joueur : `_fullFoundCounted`, `_choiceIndex`, `_buzzLocked`, `_disconnected`, `_dcTimer`

  Pour une manche coupée, ce n'est pas grave : elle est rejouée et les scores reviennent à `scoreBeforeRound` (`snapshot.js:121-128`). Mais la convention « `_` = éphémère » est implicite. Un futur minuteur ou objet non sérialisable ajouté sans `_` et hors `SKIP` ne casse pas l'appel : la sérialisation de supabase-js échoue dans `rpc()`, l'erreur est attrapée, et chaque sauvegarde échoue en silence, à part le compteur `snapshot_failed`.

- **La ligne de titres absente ou d'une autre version :** `fullPlaylist` est réduite à `played` + `sessionPlaylist` (`snapshot.js:91-93`). Les QCM tirent alors leurs leurres dans un petit pool, et il y a moins de titres de réserve.
- **`buzzer` et `videoOutage`** repartent à `null` (`snapshot.js:110-118`).
- **Fréquence.** `saveSnapshot` n'est appelée qu'en 11 endroits répartis dans 5 fichiers : `rooms.js`, `rounds.js`, `pro.js`, `reclaim.js`, `snapshot.js`. Pas de sauvegarde sur pause (`timers.js:104-121`), correction de score (`control.js:79-100`), équipes renommées ou réaffectées, exclusion, arrivée de joueur ou entracte (`evening.js`). Sur SIGTERM, `freezeAndSaveAll` rattrape tout. Mais après un crash ou un OOM, une pause demandée par l'hôte est perdue, la manche repart seule (`restored = "resume"`, `snapshot.js:133-134`) et les corrections de score disparaissent. Le commentaire « écrit à chaque changement de joueurs » (`snapshot.js:2`) ne correspond pas au code.

## 9. Tests

Volumes :

| Zone               | Fichiers | Tests (`it`) | Lignes |
| ------------------ | -------: | -----------: | -----: |
| `salon/`           |       45 |          373 |  7 957 |
| `game/`            |       17 |          122 |  3 144 |
| `socket/` racine   |        4 |           33 |      — |
| `components/salon` |       42 |          349 |      — |

Seuils de couverture : 89 / 82 / 88 / 91 (`vitest.config.js:21`).

Forces :

- Des tests en français qui décrivent des scénarios réels de soirée (`snapshot.test.js:102-205`).
- Entrées hostiles sur tous les handlers (`hostile.test.js`).
- Une regex `SECRETS` qui vérifie qu'aucune réponse ni aucun média n'arrive sur un téléphone (`soireeHarness.js:12-13`).
- Minuteurs simulés dans 21 fichiers.
- Instantané testé en aller-retour JSON.

Angles morts :

- **Peu de vrai Socket.io** : seulement 3 harnais (`soireeHarness`, utilisé par 3 tests, `partieHarness`, `vraiClient`). Les autres tests appellent `handlers.x()` sur une fausse socket. L'ordre réel des messages, les reconnexions et les salles ne sont donc presque pas testés.
- **Pas de tests de propriétés ni d'ordre aléatoire de commandes,** du type « quelle que soit la séquence pause, next, buzz, restart, video_failed, déconnexion, les invariants tiennent : une seule manche active, au plus un intervalle, score ≥ 0, phase cohérente avec les drapeaux ». C'est exactement ce qui aurait attrapé la pause pendant la recherche du média (§1).
- Pas de test des droits de régie entre salons (traité dans le hotfix), ni des deux copies de modules (§4).
- **Instantané** testé sur des fixtures fixes, pas sur des états générés. Le CLAUDE.md demande que tout nouveau champ soit couvert, mais rien ne le vérifie automatiquement (pas de liste de champs connue).
- **Horloge** : `Date.now()` est appelé en direct partout. Les minuteurs simulés le contrôlent, mais il n'y a pas d'horloge injectée.
- **E2E** : `e2e.yml:6-9` ne tourne qu'à la main ou sur `release/**`, et un seul scénario de soirée complète existe (`e2e/salon.spec.js:11`).

## 10. Langage

JavaScript pur : **0 `@param`, `@typedef` ou `@returns` dans `src/lib/server/socket/`**, aucun `@ts-check`, ni `jsconfig.json` ni `tsconfig.json` à la racine, donc pas de `checkJs`. `svelte-check` ne vérifie pas les types du serveur.

Conséquences : la forme de l'état (environ 50 champs dans `game`), les payloads de 80 événements et les signatures `(code, io, …)` ne sont vérifiés que par les tests. Une faute de frappe dans un nom de champ, comme `game.timerActiv`, passe en silence. Le contrat client/serveur ne peut pas être partagé. Les refactorings reposent sur le grep. Les validateurs de `safe.js` seraient le bon point de départ d'un schéma unique (Valibot ou Zod en `.js` avec JSDoc, ou TypeScript), d'où l'on tirerait à la fois la validation et les types.

---

## Top 10 des risques (impact sur une soirée en public d'abord)

1. **Droits de régie (critique)** : défaut de contrôle des droits, corrigé à part en hotfix avec son test. Détails volontairement absents de ce document public.
2. **Pause pendant la recherche du média** (`rounds.js:199-210`, `timers.js:105,144`). La musique joue sur la TV alors que tout le monde voit « pause », puis des minuteurs doubles à la reprise. Visible devant la salle.
3. **Revanche en pleine partie** (`control.js:247-291`, `persist.js:10`) : les scores de la partie interrompue ne vont ni dans le classement de soirée ni en base, et la ligne `play.games` n'est jamais fermée. Contraire à une règle du CLAUDE.md, et cela fausse les chiffres « soirées réussies ».
4. **Deux copies de `snapshot.js` en production** (`state.js:15-16`, `snapshot.js:175,234,260`, `api/salon/+server.js:7`). Un salon fermé peut renaître par `GET /api/salon`, et des écritures peuvent passer pendant le gel du SIGTERM. Rare, mais déroutant le jour où ça arrive.
5. **Instantané incomplet entre deux phases** (11 appels à `saveSnapshot`, pas de sauvegarde sur pause, correction de score, équipes ou entracte). Après un crash, la partie repart seule malgré la pause et les corrections de l'animateur sont perdues.
6. **Rejet silencieux et `ack` jamais appelé** (`safe.js:50-55`). Un client peut rester bloqué sur un bouton en attente, et personne ne le voit : aucun compteur, aucun journal.
7. **Machine à états implicite** (4 phases × 6 drapeaux, 52 tests de phase dispersés, `starting` inventé par le client). Chaque nouvelle fonction ajoute des combinaisons non gardées. C'est la cause racine des risques 2 et 3.
8. **Minuteurs gérés à la main dans 5 listes d'effacement divergentes** (`rounds.js:50-57`, `timers.js:24-27,38-45`, `snapshot.js:215-221`, `control.js:261-264`). Risque de doublons ou d'orphelins à chaque ajout.
9. **Observabilité trop pauvre pour un post-mortem** : un journal de salon de 30 lignes en mémoire, 14 `console.*` non structurés, pas d'événements persistés par soirée. Une plainte client du lendemain ne peut pas être chronologiquement reconstituée.
10. **Pas de types ni de contrat partagé** (0 JSDoc, environ 83 noms d'événements en chaînes libres, 3 vues d'arrivée construites à la main, `salon_reclaim_pending` déjà orphelin). La dérive entre serveur et clients ne se voit qu'en soirée.

Hors top 10, à surveiller : `flash` garanti seulement par le client TV (`hostEvents.js:178`) ; dépendance de `salon` vers `game/audio.js` (`media.js:5`) ; `uncaughtException` avalé (`server.js:43-48`) ; e2e lancé seulement à la main ou sur les branches de release.

## Ce qui est bien fait et à garder

- **`safe()` systématique avec des schémas** (`safe.js`) et le test d'entrées hostiles sur tous les handlers. Protection anti-prototype (`key()`, `safe.js:12-13`).
- **Le serveur est la seule source de vérité du chrono, par heure de fin** (`timers.js:89-101`) : les écrans comptent seuls et ratent un message sans dommage. Le moteur `game/` devrait s'en inspirer.
- **Séparation stricte de ce qui part à chaque écran** : salles `screens`, `ctrl` et `players`, et des téléphones qui ne reçoivent jamais ni média ni réponse (`rounds.js:236-242`, `phoneView.js`), vérifiée par la regex `SECRETS` dans les tests de soirée complète.
- **Instantané et reprise bien pensés** : manche coupée rejouée avec les scores d'avant, titres reliés par index, ligne de titres séparée (la leçon du 05/11), écritures sérialisées, SIGTERM borné, limitation des codes tapés au hasard (`snapshot.js`).
- **Générations (`gen`) et verrou `_resolving`** contre les recherches de média périmées (`rounds.js:164,183-197`).
- **Panne vidéo gérée comme un état** (`outage.js`) au lieu de brûler la réserve de titres. **Coalescence des diffusions de liste** pour tenir 2 000 joueurs (`players.js:135-150`, `phoneView.js:1-4`).
- **Délais de grâce réalistes pour un bar** (`leave.js:11-20`), joueurs partis conservés (`departed.js`).
- **Fichiers courts** (tous sous 300 lignes), des tests de scénario lisibles en français, des seuils de couverture qui ne baissent jamais.

**Pour l'architecture cible.** Pas de réécriture. On peut extraire progressivement un noyau pur `salon/core` qui prend l'état, une commande et l'heure, et rend le nouvel état et une liste d'effets (émissions, minuteurs, sauvegarde). Autour, on garde une machine à états explicite : phases `lobby`, `starting`, `resolving`, `round`, `paused`, `summary`, `gameover`, avec un tableau des transitions autorisées. Les adaptateurs (Socket.io, Supabase, minuteurs) restent dehors. On y ajoute un schéma unique des événements qui produit la validation, les types et le protocole client, et un journal d'événements par soirée persisté. Cela s'appuie sur les points forts ci-dessus et rend les risques 1, 2, 3, 5, 7, 8 et 9 testables par propriétés.
