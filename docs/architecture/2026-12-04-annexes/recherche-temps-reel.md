# Moteur ZIK : état de l'art fin 2026 et proposition d'architecture

Recherche faite le 4 décembre 2026. Versions relevées sur npm le jour même, sources en fin de document.

**Verdict en une phrase** : aucun framework ne vaut une migration pour ZIK aujourd'hui. Le gain vient d'idées à reprendre dans le code existant : un acteur par salon avec une file de commandes, un noyau pur `(état, commande, heure) → (état, événements, effets)`, un journal d'événements dans Postgres, une horloge injectable, des délais stockés sous forme d'heure d'échéance, un registre de types de manche et des commandes idempotentes avec accusé de réception. Tout ça se fait en JavaScript, par petites PR testées, sans dépendance nouvelle obligatoire.

Constat dans le code : `src/lib/server/socket/salon/` compte 27 modules (~4 000 lignes) qui modifient directement l'objet `salonRooms[code]`. On trouve 43 `Date.now()` dans `socket/` hors tests, des `setTimeout` posés un peu partout (`timers.js`), un `journal.js` en mémoire limité à 30 lignes pour l'admin, et `connectionStateRecovery` n'est pas activé.

---

## 1. Machines à états et acteurs côté serveur

**État de l'art**

- **XState** : la version stable est la v5, `5.33.4`, publiée le 2 décembre 2026. La v6 est en **beta** (`6.0.0-beta.8`, 2 décembre 2026, première beta le 5 novembre). Pour un serveur de jeu, la v6 change beaucoup de choses :
  - le format des instantanés persistés n'est **pas compatible** avec la v5 ;
  - les délais en attente sont enfin persistés (`snapshot.timers`), donc les échéances survivent à une restauration ;
  - les machines sont versionnées et `machineVersions()` sert à migrer les instantanés ;
  - `assign`, `sendTo`… disparaissent au profit de transitions-fonctions ;
  - `@xstate/inspect` est supprimé, remplacé par l'option `inspect` ou `@statelyai/sdk/inspect`.

  En v5, `getPersistedSnapshot()` persiste les acteurs enfants en profondeur, mais au redémarrage les invocations repartent de zéro. La doc renvoie à l'event sourcing quand il faut rejouer.

- **Robot** (`robot3` 1.4.0) : machine à états minuscule et fonctionnelle, sans inspecteur ni persistance.
- **Zag** (`@zag-js/core` 1.49) : pensé pour les composants d'interface, ça ne sert à rien côté serveur.
- **Machine maison et « functional core, imperative shell »** : une table de transitions pure, testée exhaustivement, entourée d'une coquille qui fait les entrées-sorties (sockets, base, minuteries). C'est la forme la plus robuste en JavaScript sans TypeScript.
- **Modèle acteur** : un acteur par salle, c'est le modèle de Cloudflare Durable Objects (un objet à fil unique par salle), de Rivet Actors et des Rooms Colyseus. L'acteur possède son état, traite ses messages **un par un** dans une file, et rien d'autre ne le modifie.

**Options**

| Option                           | Maturité            | Coût de migration                                                                                | Quand ça ne vaut pas le coup                                                                                          |
| -------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| XState v5 maintenant             | stable, très mûre   | élevé : réécrire les 27 modules en machine, sans types en JS, avec la v6 incompatible qui arrive | **maintenant** : migrer vers la v5 pour remigrer vers la v6 dans quelques mois, avec un format d'instantané qui casse |
| XState v6 après sa sortie stable | beta                | élevé                                                                                            | tant que la beta bouge (8 betas en un mois). À réévaluer quand la stable sort, pour l'inspecteur visuel               |
| Acteur maison + noyau pur        | outil déjà maîtrisé | progressif, phase par phase                                                                      | jamais : c'est le socle de tout le reste                                                                              |

**Avis pour ZIK** : il ne faut pas d'XState maintenant. Je ferais une classe `SalonActor` par salon :

- une méthode `dispatch(cmd)` qui met les commandes en file et les traite une par une, y compris quand elles attendent la base ;
- un noyau pur `reduce(state, event)` avec une table de phases explicite (`lobby → countdown → round → reveal → break → end`), où toute transition non listée est refusée et journalisée ;
- des effets renvoyés sous forme de données (`emit`, `schedule`, `persist`) et exécutés par la coquille.

On obtient l'essentiel de ce qu'apporte XState (transitions explicites, testables, illustrables) sans dépendance ni réécriture d'un bloc. Si plus tard on veut le visualiseur Stately, une table de transitions bien faite se traduit en machine v6 en quelques heures.

## 2. Event sourcing et journal d'événements

**État de l'art** : deux familles.

- **Vrai event store** : Emmett `@event-driven-io/emmett-postgresql` 0.42.5 (12 novembre 2026). Il crée ses propres tables partitionnées (`emt_streams`, `emt_messages`, `emt_subscriptions`), fait de la concurrence optimiste par version de flux et des projections inline, et migre son schéma tout seul par défaut. La page Postgres de la doc dit elle-même qu'elle a été rédigée par IA et qu'elle n'est pas encore vérifiée.
- **Variante légère** : commandes → validation → événements → réducteur pur. On ajoute les événements dans une table Postgres, et l'instantané sert de point de reprise. C'est aussi ce que fait Temporal (« durable gaming sessions ») : l'état se reconstruit en rejouant l'historique, ce qui oblige à un code déterministe (`now()` et `random()` fournis), et les doublons sont filtrés par un `event_id`.

**Options**

1. **Journal léger maison** (recommandé). Une table `salon.events (salon_code, seq, type, payload jsonb, at)`, clé `(salon_code, seq)`, écrite **par lots** (toutes les ~1 s et à chaque changement de phase), jamais une écriture par réponse. Le 5 novembre 2026, des réécritures trop fréquentes ont déjà saturé la base : c'est noté dans `snapshot.js`. La reprise se fait avec le dernier instantané plus les événements qui le suivent. Les mêmes événements servent à rejouer une soirée pour déboguer, à alimenter l'onglet admin et à écrire des tests « golden » à partir de vraies soirées.
2. **Emmett**. Il apporte un vrai event store, mais il est en 0.x, très orienté TypeScript, avec son propre schéma et une auto-migration qui contredit la règle « toute structure passe par une migration en PR ». Ce n'est **pas** pour ZIK.
3. **Event sourcing complet** (l'état n'est _que_ la somme des événements). Coût élevé et risque fort en soirée. À réserver à un futur où l'on aurait plusieurs instances.

**Avis** : la variante légère est la plus rentable de toute cette étude. Elle donne « rejouer une soirée », « reprendre après un crash sans perdre les 40 dernières secondes » et « voir ce qui s'est passé » d'un seul coup. Il faut garder l'instantané actuel comme source principale de reprise : le journal complète, il ne remplace pas. Une précaution : les `payload` ne contiennent jamais de donnée que le téléphone ne doit pas voir si un jour le journal est exposé, ou alors il est filtré par rôle.

## 3. Frameworks de serveurs de jeu et de salles

| Outil                                        | Version et date                                                                    | Ce qu'il fait                                                                                                                                                                                                                                      | Pour ZIK                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Colyseus**                                 | `@colyseus/core` 0.18.30 (25 novembre 2026), 0.18.0 du 22 mai 2026, MIT, Node ≥ 22 | Rooms à état synchronisé par schéma (Schema 5.0 : encodeur environ 2,4 fois plus rapide), `StateView` pour filtrer par client, reconnexion qui réconcilie l'état, `@colyseus/admin` (beta), plugins de room. Annoncée comme « dernière avant 1.0 » | **Ne pas migrer.** Il faudrait réécrire transport et clients, et la synchronisation par schéma vise des jeux à tick rapide. **À emprunter** : la séparation `onDrop` / `allowReconnection(client, s)` / `onReconnect` / `onLeave`, `onBeforeShutdown`, `onDispose` pour persister, et le moniteur de rooms                           |
| **PartyKit / PartyServer / Durable Objects** | `partyserver` 0.5.10 (août 2026), sur Cloudflare                                   | Un objet à fil unique par salle, des alarmes persistées, du stockage SQLite par objet                                                                                                                                                              | **Non** : l'offre gratuite plafonne à 100 000 requêtes par jour (un salon de 2 000 téléphones s'en approche), sinon c'est payant. Ça contredit « pas de quota ». **À emprunter** : le modèle mental de l'objet par salle et des alarmes stockées sous forme d'heure. `celld` (Ryan Dahl, août 2026, DO auto-hébergés) est trop jeune |
| **Liveblocks**                               | SaaS                                                                               | Collaboration temps réel                                                                                                                                                                                                                           | **Non** : 10 connexions par room en gratuit, Pro à 30 $ par mois, auto-hébergement réservé à l'offre Enterprise                                                                                                                                                                                                                      |
| **boardgame.io**                             | 0.50.2, **novembre 2022**                                                          | Phases, tours, étapes, coups purs, plugins                                                                                                                                                                                                         | **Mort** : aucune version depuis 4 ans. **À emprunter** : les coups sont des fonctions pures `(G, ctx) → G` et le découpage phase/tour/étape                                                                                                                                                                                         |
| **Rivet** (`rivetkit`)                       | 3.0.0 (1er novembre 2026), 3.1.2 (2 décembre 2026), Apache-2.0                     | Acteurs à état en mémoire, SQLite par acteur, WebSockets, planification, hibernation, auto-hébergeable (guide Railway). Dépend d'un stockage objet                                                                                                 | C'est le plus proche de l'idéal conceptuel, mais la v3 a un mois et ajoute un plan de contrôle et un bucket. **Non pour 2027**, à surveiller                                                                                                                                                                                         |
| **Nakama**                                   | serveur Go, `nakama-js` 2.8.0                                                      | Gestionnaire de match autoritaire : `matchInit`, `matchJoinAttempt`, `matchLoop` à tick, `matchLeave` avec la raison, `matchTerminate` avec délai de grâce, `matchSignal`                                                                          | **Non** (Go, autre infrastructure). **À emprunter** : la liste des hooks et la raison du départ dans `leave`                                                                                                                                                                                                                         |

**Socket.io**

- La version actuelle est 4.8.4 (25 septembre 2026). Aucune v5 n'est annoncée.
- **Connection State Recovery** : l'adaptateur en mémoire le prend en charge. Le serveur garde l'`id`, les rooms et `data` du socket, puis rejoue les paquets manqués pendant `maxDisconnectionDuration`, et `socket.recovered` dit si la reprise a réussi. La doc prévient que ça « ne réussira pas toujours » : il faut quand même une resynchronisation applicative. Ça ne couvre pas un redémarrage du serveur. **C'est à activer**, par exemple avec 2 min et `skipMiddlewares: false`, car c'est gratuit pour les micro-coupures 4G des téléphones. Il faut tester que les rooms par rôle (`salon:screens:…`, `salon:ctrl:…`) restent justes après une reprise.
- **Adaptateurs** : `@socket.io/postgres-adapter` 0.5.0 et le nouveau `@socket.io/cluster-engine` 0.1.1 (septembre 2026). Pour le Postgres, la reprise de connexion est « work in progress » et LISTEN/NOTIFY exige une connexion de session, pas le pooler en mode transaction. Inutile tant qu'il n'y a qu'une instance.
- **uWebSockets.js** n'est plus sur npm (distribution par GitHub). Socket.io peut s'y brancher (`io.attachApp`), mais à 2 000 sockets ce n'est pas le goulot. **`ws`** 8.23.1 est déjà sous engine.io.
- **WebTransport** est Baseline depuis Safari 26.4 (mars 2026), mais côté Node c'est immature et ça n'apporte rien pour un blind test. **Non.**

## 4. Temps et horloge

**État de l'art** : le serveur décide de l'**heure de fin absolue**, le client estime l'écart de son horloge par des allers-retours façon NTP et affiche `endsAt - (Date.now() + offset)`. `@ircam/sync` 2.1.0 estime l'offset et la dérive en continu, avec une estimation monotone (« le temps ne recule jamais »). C'est trop pour un chrono de 20 à 30 s. Côté tests, `vi.useFakeTimers()` s'appuie sur `@sinonjs/fake-timers` 15.5.

**Options**

1. **Offset maison** (environ 30 lignes partagées). À la connexion puis toutes les 30 s, 5 pings `t0 → serveur tS → t1`. On garde l'échantillon au RTT minimal : `offset = tS - (t0 + t1)/2`. On lisse et on interdit à l'affichage de reculer.
2. **Horloge injectable par salon** : `clock = { now(), setTimeout(), clearTimeout() }`, passée à l'acteur. Le noyau pur ne lit jamais `Date.now()` : l'heure arrive avec la commande. On remplace les 43 `Date.now()` progressivement.
3. **Délais sous forme d'heure d'échéance** : chaque minuterie est un enregistrement `{ kind, dueAt }` dans l'état, sérialisable, et la coquille arme un seul `setTimeout` sur la plus proche. Au réveil après un crash, on réarme depuis `dueAt` (ou on exécute tout de suite si c'est dépassé) au lieu de relancer la durée entière. C'est exactement ce que la v6 d'XState vient d'ajouter (`snapshot.timers`) et ce que font les alarmes des Durable Objects.

**Avis** : la 2 et la 3 sont prioritaires, car elles rendent les tests déterministes et la reprise exacte. La 1 sert seulement si on constate des écarts d'affichage entre la TV et les téléphones. Pour les durées mesurées côté serveur, utiliser `performance.now()`, qui ne bouge pas si l'horloge système est corrigée.

## 5. Extensibilité : modes et types de manche

**État de l'art** : un registre et des hooks de cycle de vie. Colyseus propose des plugins de room (0.18), boardgame.io des plugins et des phases, Nakama un gestionnaire de match avec 7 hooks fixes. Le motif commun :

```js
defineRoundType({
  id: 'classic', version: 1,
  options: schema,           // validé comme les payloads safe()
  init(ctx), onAnswer(state, answer, ctx), onTick?(state, ctx),
  reveal(state), score(state, answer), // passe par gradeGuess / fuzzy.js
  phoneView(state), screenView(state), // vues par rôle : jamais de média côté téléphone
})
```

**Avis** : à faire quand le deuxième ou troisième type de manche arrive, pas avant (règle Ponytail). Le geste le plus utile tout de suite est une **suite de tests de contrat** qui tourne sur chaque type enregistré :

- l'état est sérialisable et survit à l'instantané ;
- `phoneView` ne contient jamais `videoId` ni `audioUrl` ;
- un joueur parti reste compté ;
- les entrées hostiles sont rejetées.

Chaque type a un `version` pour migrer les instantanés, sur le même principe que `machineVersions` en v6.

## 6. Résilience

**État de l'art** : Node n'est pas la BEAM, donc « let it crash » se transpose **par salon, pas par processus**.

- **Supervision** : un registre des acteurs. Si le traitement d'une commande lève une exception ou viole un invariant (phase inconnue, score négatif…), l'acteur passe en « dégradé ». Le superviseur le recrée depuis le dernier instantané plus le journal, puis prévient l'admin et la régie. Les autres salons ne sont pas touchés. `safe()` attrape déjà les exceptions, il manque la remise d'aplomb de l'état.
- **Isolation forte** : un salon par `worker_threads` (ou `piscina` 5.4) protège d'une boucle infinie. En contrepartie, l'état est copié entre fils, les rooms socket restent dans le fil principal et la complexité double. **Ça ne vaut pas le coup** à cette échelle. Mieux vaut une sonde de latence de boucle (`perf_hooks.monitorEventLoopDelay`) dans `/admin/statut`, avec une alerte au-delà de 100 ms.
- **Idempotence** : chaque commande critique (buzz, réponse, `next`, `start`) porte un `cmdId` choisi par le client. L'acteur garde les N derniers `cmdId` par joueur, et un doublon renvoie le même résultat sans rejouer. Le client envoie avec `socket.timeout(5000).emitWithAck()` et réessaie **avec le même `cmdId`**. Temporal fait pareil (un `event_id` pour écarter les doublons).
- **Messages manqués** : un numéro `seq` par salon sur chaque diffusion d'état. Si le client voit un trou, il demande `salon:sync` et reçoit la vue complète **de son rôle**. Avec la reprise de connexion Socket.io, ça couvre aussi bien les micro-coupures que les cas où la reprise échoue.
- **Arrêt propre** : déjà en place (instantané sur `SIGTERM`, 5 s), à garder.
- **Effect** 4.0 (stable depuis le 30 septembre 2026, support jusqu'en septembre 2029) apporte concurrence structurée et supervision, mais c'est un framework pensé TypeScript, avec une forte courbe d'apprentissage. **Non** pour un projet JavaScript tenu par une personne.
- **Node** : la version 22 est en fin de vie le **30 avril 2027**, la 24 le 30 avril 2028. À partir de la 27, une seule version par an. Il faut prévoir de passer à Node 24 au premier semestre 2027 (Colyseus 0.18 exige déjà Node ≥ 22).

**Le cœur « où l'on voit tout »** : le registre d'acteurs, le journal d'événements et les échéances donnent gratuitement une page `/admin/salons/<code>` en direct. On y voit la phase, la table des transitions avec l'état courant en surbrillance, les 50 derniers événements, les échéances, les joueurs et leur `seq`, la latence de boucle et un bouton « rejouer jusqu'ici ». C'est l'équivalent maison du moniteur Colyseus ou de l'inspecteur Stately, sans dépendance.

---

## Ce que je ferais

Une PR par point, toujours via `develop`, avec tests :

1. **Horloge injectable et échéances stockées** : `clock` par salon, minuteries en `{ kind, dueAt }` dans l'état, réarmement depuis `dueAt` à la restauration. Tests déterministes avec de fausses minuteries. C'est le plus petit risque pour le plus gros gain de fiabilité au redémarrage.
2. **Activer la Connection State Recovery de Socket.io** (`maxDisconnectionDuration` de 2 min), plus `seq` par salon et `salon:sync` par rôle pour les reprises ratées. Test d'intégration : couper un téléphone 10 s en pleine manche.
3. **Commandes idempotentes avec accusé de réception** sur buzz, réponse et commandes de régie (`cmdId`, `emitWithAck`, retry). Test : le même `cmdId` envoyé deux fois ne compte qu'une fois.
4. **`SalonActor` avec file de commandes et table de phases explicite** : seul `dispatch` modifie l'état. On migre module par module (d'abord `rounds`, `answers` et `buzzer`) sans casser les autres, en gardant les fichiers sous 300 lignes.
5. **Journal d'événements léger** : table `salon.events` (migration avec RLS fermée et accès réservé au serveur), écriture par lots, reprise par instantané plus événements, outil `scripts/replay` pour rejouer une soirée réelle dans un test.
6. **Superviseur par salon** : exception ou invariant violé → salon recréé depuis l'instantané et le journal, alerte admin. Ajouter la sonde de latence de boucle dans `/admin/statut`.
7. **Page admin « cœur du salon »** en direct, nourrie par le registre et le journal. C'est l'outil de surveillance et de débogage demandé, sans service tiers.
8. **À surveiller sans agir** : XState v6 stable (inspecteur visuel), Rivet 3.x, Node 24 avant avril 2027. Le registre de types de manche attend le prochain nouveau type de manche.

---

## Sources

- XState v5 → v6 (beta, changements persistance, timers, inspection) : https://prod.stately.ai/docs/xstate/v6/xstate-v5-to-v6
- Versions XState : https://www.github.com/statelyai/xstate/releases et npm `xstate` (dist-tags du 4 décembre 2026 : latest 5.33.4, beta 6.0.0-beta.8)
- Persistance XState v5 : https://stately.ai/docs/persistence
- Annonce XState v5 : https://stately.ai/blog/2023-12-01-xstate-v5
- Colyseus 0.18 : https://colyseus.io/blog/colyseus-018-is-here/
- Cycle de vie des rooms Colyseus : https://docs.colyseus.io/room/lifecycle
- Socket.io, reprise de connexion : https://socket.io/docs/v4/connection-state-recovery/
- Versions de Socket.io : https://www.GitHub.com/socketio/socket.io/releases
- Adaptateur Postgres de Socket.io : https://socket.io/docs/v4/postgres-adapter/
- Rivet : https://raw.githubusercontent.com/rivet-dev/rivet/main/README.md, https://rivet.dev/
- Tarifs Durable Objects (offre gratuite et quotas) : https://developers.cloudflare.com/durable-objects/platform/pricing
- celld (Ryan Dahl) : https://theregister.com/devops/2026/08/12/nodejs-creator-liberates-durable-objects-from-cloudflare-with-celld/5286954
- PartyServer : https://github.com/threepointone/partyserver
- Tarifs Liveblocks : https://liveblocks.io/pricing.md
- Feuille de route boardgame.io : https://www.github.com/boardgameio/boardgame.io/blob/main/roadmap.md (dernière version 0.50.2 du 10 novembre 2022 selon npm)
- Match autoritaire Nakama : https://heroiclabs.com/docs/nakama/concepts/multiplayer/authoritative/llm.md
- Emmett sur PostgreSQL : https://event-driven-io.github.io/emmett/event-stores/postgresql.html
- Temporal, sessions de jeu durables : https://docs.temporal.io/guides/durable-gaming-sessions
- @ircam/sync : https://www.npmjs.com/package/@ircam/sync
- WebTransport Baseline (Safari 26.4) : https://webrtc.ventures/2026/04/webtransport-is-now-baseline-what-it-means-for-real-time-media/
- Effect 4.0 : https://infoq.com/news/2026/11/effect-4-0-release
- Calendrier Node.js : https://nodejs.org/en/blog/announcements/evolving-the-nodejs-release-schedule et fins de vie de Node 22 et 24 : https://dev.to/endoflifeai/nodejs-22-lts-eol-date-support-timeline-and-what-comes-next-30dm
- Les autres versions (`robot3`, `@zag-js/core`, `partyserver`, `rivetkit`, `@socket.io/cluster-engine`, `ws`, `piscina`, `@sinonjs/fake-timers`, `@event-driven-io/emmett-postgresql`) ont été relevées par `npm view` le 4 décembre 2026.
