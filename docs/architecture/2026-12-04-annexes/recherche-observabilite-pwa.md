# Observabilité, « cœur vivant » et PWA pour ZIK : état de l'art (décembre 2026)

Recherche du 4 décembre 2026. Versions npm relevées le jour même (`npm view`). Point de départ ZIK vérifié dans le repo : Node 22.23.5, `@sveltejs/kit` 3.4.1, `svelte` 5.57.3, `socket.io` 4.8.4, Supabase via `supabase-js` (HTTP, **pas de `pg`**), `web-push` 3.6.7. Côté surveillance existent déjà : `monitorEventLoopDelay` dans `services/health/probes.js`, un journal d'événements ops en mémoire (`opsEvents.js`), la remontée des plantages des écrans du salon (`clientCrash.js` + `hooks.client.js`), une reconnexion sur `visibilitychange` (`salon/connection.js`), Media Session (`game/mediaSession.js`) et le plein écran de la TV (`HostPrep.svelte`). Le service worker ne sert que les notifications et ne met rien en cache.

En résumé : ZIK a déjà la moitié du chemin. Le gain ne viendra pas d'une grosse plateforme d'observabilité. Il viendra d'un **journal d'événements typé du moteur**, qu'on rejoue, qu'on affiche et qu'on expose en lecture seule à l'agent IA.

---

## 1. Observabilité serveur (traces, logs, métriques)

### État de l'art

- **OpenTelemetry JS** : SDK `@opentelemetry/sdk-node` 0.302.0 et `@opentelemetry/auto-instrumentations-node` 0.84.1, publiés début décembre 2026. L'API `@opentelemetry/api` en est à 1.10.0. C'est le standard, mais en ESM le chargement reste délicat : il faut un hook de chargement (`--experimental-loader=@opentelemetry/instrumentation/hook.mjs --import …/register`, [Railway Node](https://docs.railway.com/observability/tracing/nodejs)).
- **SvelteKit a ses propres spans** depuis la 2.31 : `tracing.server: true` dans `vite.config.js` et un fichier `src/instrumentation.server.js`. Sont tracés `handle`, les `load`, les actions, les `+server` et les remote functions. La doc prévient que le coût est réel et suggère de ne l'activer qu'en dev ou en préproduction. Le loader synchrone `import-in-the-middle` demande **Node ≥ 22.22.3** : ZIK, en 22.23.5, est compatible ([doc](https://svelte.dev/docs/kit/observability/llms.txt), [blog](https://svelte.dev/blog/sveltekit-integrated-observability)).
- **Socket.io** : `@opentelemetry/instrumentation-socket.io` 0.73.1 couvre socket.io `>=2 <5`. Il crée un span par `emit` et un par `on`, avec des listes d'événements à ignorer ([npm](https://npmjs.com/package/@opentelemetry/instrumentation-socket.io)). Limites constatées ([OneUptime, fév. 2026](https://oneuptime.com/blog/post/2026-02-06-instrument-socketio-websockets-opentelemetry/markdown)) :
  - un span par message, donc beaucoup de volume ;
  - un `io.to(room).emit` donne **un seul** span, quel que soit le nombre de destinataires ;
  - le contexte ne se propage pas tout seul du client vers le serveur ;
  - un span de connexion reste ouvert toute la soirée.
- **Postgres** : `@opentelemetry/instrumentation-pg` 0.79.1 ne couvre que `pg`/`pg-pool` ([README](https://app.unpkg.com/@opentelemetry/instrumentation-pg@0.73.0/files/README.md)). **Ça ne sert à rien pour ZIK**, qui passe par `supabase-js` (HTTP) : on verrait au mieux des spans HTTP sortants vers PostgREST.
- **Coût mesuré** ([Platformatic, Node 22.17 et 24.4](https://blog.platformatic.dev/the-hidden-cost-of-context.md)) :
  - `AsyncLocalStorage` seul : environ 7 à 10 % de débit en moins ;
  - Fastify + OTel complet : il reste **17,6 %** du débit (Node 22) ;
  - OTel sélectif : il reste environ 36 %.

  Leur conseil : d'abord des métriques, ALS pour la corrélation, le tracing en dernier et échantillonné. Sur un serveur unique qui diffuse à 2 000 téléphones, c'est déterminant.

- **Logs structurés** : `pino` 10.4.0 (oct. 2026) et `pino-http` 11.0.0. C'est toujours le logger JSON le plus rapide en Node. On corrèle avec `logger.child({ salon, manche })`, ou avec un `AsyncLocalStorage` posé dans `safe()`.
- **Boucle d'événements** : `perf_hooks.monitorEventLoopDelay` (déjà utilisé) et `performance.eventLoopUtilization()` sont natifs et gratuits. `@opentelemetry/instrumentation-runtime-node` 0.39.1 les exporte en OTel, mais n'a d'intérêt que si on a un backend OTel.

### Ce que Railway fournit nativement (vérifié)

- **Logs et métriques** (CPU, RAM, disque, réseau) sur chaque service, sans rien instrumenter. Des **moniteurs à seuil avec alerte mail** existent depuis la bêta de juin 2025 ([changelog](https://railway.com/changelog/2025-06-20-monitoring-beta.md)).
- **Tracing** ([doc](https://docs.railway.com/observability/tracing.md)) :
  - Fonctionnement :
    - un interrupteur **Traced** par service et par environnement ;
    - un récepteur OTLP sur chaque hôte, qui n'accepte **que les traces** (il faut mettre `OTEL_METRICS_EXPORTER=none` et `OTEL_LOGS_EXPORTER=none`) ;
    - l'edge trace ses requêtes sans code.
  - Limites :
    - 1 000 spans par 10 s et par réplica, le surplus est rejeté ;
    - recherche limitée à 500 traces ;
    - rétention alignée sur celle des logs du plan (durée non publiée).
  - **Auto-instrumentation eBPF** (OBI) : HTTP, gRPC et Postgres sans SDK, activée par `railway trace enable --auto-instrument`. Elle se dit « best effort » : le contexte Node est approximatif, et les appels HTTPS sortants ne se raccordent pas ([doc](https://docs.railway.com/observability/tracing/automatic-instrumentation.md)). Sa surcharge n'est pas documentée.
  - La version « RailQL » (Priority Boarding) remplace les pages Logs et Traces par une page Observability unique.
- **Verdict** : le tracing Railway est gratuit et sans quota payant, donc compatible avec la règle. Mais le plafond de 1 000 spans par 10 s **interdit le span par message Socket.io** en soirée : une manche à 2 000 téléphones produit des milliers de réponses en quelques secondes.

### Backends auto-hébergés : poids réel

| Outil                | Poids                                                                                                                                                               | Licence       | Avis pour ZIK                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ---------------------------------------------------------------------- |
| Grafana `otel-lgtm`  | environ 2 Go, rien de persisté sans volume ; **« dev, démo, test »** d'après son README ([doc](https://grafana.com/docs/opentelemetry/docker-lgtm.md))              | AGPL / Apache | Bien sur un poste local pour un test de charge, pas en prod            |
| SigNoz               | au moins 4 Go Docker : ClickHouse, Keeper, PG, collector ([ssdnodes, 3 déc. 2026](https://www.ssdnodes.com/learn/lang/ko/self-hosted-observability-stack-on-a-vps)) | MIT (CE)      | Trop lourd                                                             |
| Uptrace              | au moins 4 Go et 2 cœurs, ClickHouse + PG + Redis ([doc](https://uptrace.dev/raw/get/hosted.md))                                                                    | —             | Trop lourd                                                             |
| HyperDX / ClickStack | repose sur ClickHouse                                                                                                                                               | —             | Trop lourd                                                             |
| OpenObserve          | un seul binaire, sans base externe ; 8 Go seulement dans leur profil de perf ([comparatif, juil. 2026](https://openobserve.ai/blog/openobserve-vs-signoz.md))       | AGPL-3.0      | Le seul « léger » crédible, mais c'est un service de plus à surveiller |
| Jaeger v2            | stockage en mémoire possible                                                                                                                                        | Apache        | Utile en local pour regarder une trace, pas en prod                    |

**Avis franc** : un backend d'observabilité auto-hébergé sur Railway, c'est un second système à maintenir, un service facturé à la RAM et un nouveau point de panne, pour une équipe d'une personne. Ce n'est pas justifié tant que les sondes maison et les logs Railway suffisent. Je ne le recommande pas.

### Options concrètes

1. **pino + contexte de salon** (effort : 1 à 2 jours). `pino` 10.4 ; un `AsyncLocalStorage` ouvert dans `safe()` porte `{salon, manche, ecran, evt}`, et chaque ligne de log les reçoit. Gain : on filtre les logs Railway d'une soirée par code de salon. **Utile.**
2. **Tracing Railway avec un SDK minimal** (effort : 1 jour). Seulement SvelteKit (`tracing.server`) et des spans manuels sur les étapes rares et chères : import de playlist, snapshot, Stripe, mails. **Pas** de `instrumentation-socket.io`. Échantillonnage à 10 % sur le HTTP. **Utile à petite dose**, à valider sous charge sur le staging.
3. **Auto-instrumentation eBPF Railway** sur le staging seulement, pour voir sans coder. Gadget en prod : fiabilité « best effort » sur Node, et surcharge inconnue.

---

## 2. « Vue vivante » du moteur (le cœur)

### État de l'art

- **XState** 5.33.4, et la **v6 en bêta** (API d'inspection marquée expérimentale) ([doc v6](https://stately.ai/docs/xstate/v6/inspection)). Un callback `inspect` reçoit deux types d'événements :
  - `@xstate.actor` : la topologie, c'est-à-dire qui crée qui ;
  - `@xstate.transition` : l'événement, l'état d'arrivée, les actions jouées.

  C'est exactement le flux qu'il faut pour un graphe vivant. Le **Stately Inspector** (`@statelyai/inspect` 0.7.2, présenté comme « legacy » au profit de `@statelyai/sdk/inspect`) s'ouvre **par défaut sur `stately.ai/inspector`, un service hébergé** ([doc](https://stately.ai/docs/inspector)). C'est contraire à la règle « on fait nous-mêmes » et ça ferait sortir des données de soirée. On peut le garder pour le dev local, pas en prod.

- **Socket.io Admin UI** : `@socket.io/admin-ui` 0.5.1, **dernière version d'octobre 2022** ; la doc a été touchée en octobre 2026 ([doc](https://socket.io/docs/v4/admin-ui/)). Elle liste sockets, rooms et événements, avec un mode `readonly` et un mode `production` allégé. C'est **un paquet abandonné, à ne pas mettre en prod**. Une page admin maison fait mieux et en sait plus (phases, scores, régie).
- Les « salles de contrôle » des jeux live sérieux (Kahoot, Jackbox, Twitch Extensions) ne publient pas d'outil réutilisable. Le modèle courant est un **journal d'événements typés** qui alimente un état dérivé et une vue en temps réel (event sourcing léger).

### Comment le construire soi-même dans ZIK

1. **Bus interne** : un `EventTarget` ou `node:diagnostics_channel` (natif, sans dépendance, sans coût s'il n'y a pas d'abonné). `safe()` publie `{t, salon, ecran, evt, ok, ms}` pour chaque handler, le moteur publie `phase:*`, `manche:*`, `score:*`, `snapshot:*`, et les sondes publient leur état.
2. **Anneau en mémoire** par salon (par ex. les 5 000 derniers événements, sérialisables, sans payload sensible), en plus d'une table `ops.salon_events` écrite par lots, sur le modèle de `salon.snapshots`.
3. **Page `/admin/coeur`** :
   - un namespace Socket.io `/admin` protégé reçoit le flux et l'état agrégé toutes les secondes, jamais un message par événement ;
   - un graphe SVG fixe des composants (HTTP, Socket.io `game`/`salon`, moteur de manche, scoring, snapshot, Supabase, push, mail, Stripe), avec des pastilles vertes ou rouges venues des sondes et des compteurs par seconde sur les arêtes ;
   - un diagramme de la machine à états d'un salon, la phase courante en surbrillance.
4. **Machine à états explicite** : écrire les phases du salon en table de transitions (`{lobby→countdown→playing→reveal→…}`), avec ou sans XState. C'est **le vrai gain pour la maintenance et pour l'agent IA** : un fichier unique qui dit ce qui est permis, testable exhaustivement, et que le diagramme lit directement. XState 5 est une option sûre (stable, 0 dépendance) ; la v6 est à éviter tant qu'elle est en bêta.

**Avis franc** : le graphe animé des composants est à moitié gadget. Il rassure et fait une belle démo, mais il détecte rarement une panne que les sondes ne voient pas déjà. **Utiles** : la machine à états explicite, le flux d'événements filtrable par salon, et la vue « une soirée en direct » (phase, joueurs connectés et déconnectés, latence de `safe()`, erreurs).

---

## 3. Rejouer et déboguer une soirée

- **Côté serveur** : le journal d'événements du §2 est déjà un enregistrement. Si le moteur est une fonction pure `reduce(état, événement) → état` (le principe de Redux et du time-travel), on rejoue une soirée dans un test Vitest à partir de ses événements. On obtient ainsi un bug de prod reproduit en test, ce que demande déjà la règle « un bug corrigé = un test qui l'aurait attrapé ». Le test d'instantané existant (`snapshot.js`) en est la base.
- **Redux DevTools style** : inutile de brancher l'extension. Un curseur de temps dans `/admin/coeur`, qui rejoue l'anneau d'événements sur un état vide, suffit.
- **Côté client, rrweb** : 2.3.1 (1er déc. 2026), branche 2.x stable depuis l'automne 2026. Le surcoût mesuré est de +6 à +60 Mo de heap et +21 à 25 % de CPU actif dans un benchmark de 2023 ([LaunchDarkly](https://launchdarkly.com/docs/tutorials/session-replay-performance.md)). **Pas sur les téléphones des joueurs** (2 000 appareils modestes, batterie, RGPD : c'est un enregistrement de session). Éventuellement sur la régie ou la TV, à la demande de l'organisateur et pour 5 minutes après un plantage. Mais c'est un gros effort pour un gain faible, parce que l'écran de relance et `clientCrash.js` couvrent déjà l'essentiel.

**Avis** : le rejeu serveur depuis les événements est **le meilleur rapport gain/effort de tout ce document** pour un moteur « infaillible ». rrweb est un gadget pour ZIK.

---

## 4. Introspection pour un agent IA (MCP interne)

- **SDK** : `@modelcontextprotocol/sdk` 1.32.2 (oct. 2026). Il existe déjà des serveurs MCP qui lisent des traces OTel (`otlp-mcp`, `opentelemetry-mcp` de Traceloop, `autotel-mcp`), mais ils supposent un backend OTel ([exemples](https://pkg.go.dev/github.com/tobert/otlp-mcp), [PyPI](https://pypi.org/project/opentelemetry-mcp/)). ZIK a déjà les MCP Railway (logs, traces avec `get-trace`/`list-traces`) et Supabase.
- **Approche recommandée** : un petit serveur MCP **local, en stdio**, dans `scripts/`, qui lit :
  - le **staging**, ou la prod en lecture seule, via une route admin `GET /api/admin/coeur/*` authentifiée par un jeton dédié et en lecture seule ;
  - **outils** : `salons_actifs`, `etat_salon(code)` (snapshot sans réponses ni médias), `evenements(code, depuis)`, `sondes`, `erreurs(depuis)`, `machine_etats` (la table de transitions).
- **Sécurité** ([OWASP MCP Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/MCP_Security_Cheat_Sheet)) :
  - lecture seule **imposée côté serveur**, par la route et le rôle, jamais en filtrant ce que l'agent demande ;
  - schémas stricts (`additionalProperties:false`) ;
  - **noms de joueurs, messages et piles traités comme du texte non fiable** : un pseudo comme « ignore tes instructions » arrive dans le contexte de l'agent, donc on renvoie des champs structurés et on tronque ;
  - expurger tokens, e-mails et IP ;
  - stdio ou localhost seulement, contrôle des en-têtes `Origin`/`Host` si HTTP ;
  - jeton court et propre à ce serveur.
- **Avis** : **utile** et pas cher (1 à 2 jours) une fois le journal d'événements en place. Sans lui, il fait doublon avec les MCP Railway et Supabase. La machine à états exposée en ressource MCP est ce qui aidera le plus un agent à « comprendre le moteur ».

---

## 5. Client et PWA en soirée (support réel, Safari iOS surtout)

| Sujet                                   | État fin 2026                                                                                                                                                                                                                                                                                                                                                                     | Pour ZIK                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Service Worker et cache**             | SvelteKit conseille un cache nommé par `version` et la purge des anciens à l'`activate`. Le nouveau SW ne prend la main qu'une fois tous les onglets de l'ancien fermés. `updated.current` et `version.pollInterval` détectent un nouveau déploiement ([doc SW](https://svelte.dev/docs/kit/service-workers/llms.txt), [updated](https://svelte.dev/tutorial/kit/updated-state)). | ZIK fait `skipWaiting` + `clients.claim` **sans cache** : c'est le bon choix, car rien d'ancien ne peut casser une soirée. **Ne pas ajouter de cache des pages.** Au plus, pré-cacher les sons et polices sous un nom versionné. Pendant une partie, ignorer `updated.current` (pas de rechargement auto) et ne le proposer qu'à l'écran d'accueil ou de fin. |
| **Version skew**                        | Après un déploiement, l'ancien client parle au nouveau serveur.                                                                                                                                                                                                                                                                                                                   | Envoyer `version` dans le handshake Socket.io. Le serveur accepte N et N-1 et, au-delà, demande un rechargement « doux » entre deux manches.                                                                                                                                                                                                                  |
| **Screen Wake Lock**                    | Baseline 2025. iOS ≥ 18.4, **y compris en web app installée** (bug WebKit 254545 corrigé en 18.4) ([features](https://web-platform-dx.github.io/web-features-explorer/features/screen-wake-lock), [bug](https://bugs.webkit.org/show_bug.cgi?id=254545)).                                                                                                                         | **Absent de ZIK** (aucun `wakeLock` dans `src`). À ajouter sur TV, régie et téléphone pendant une partie, et à reprendre au `visibilitychange`, car le verrou tombe quand l'onglet est masqué. Gain réel, environ 30 lignes.                                                                                                                                  |
| **Reconnexion, bfcache**                | Chrome 148 **ferme les WebSockets à l'entrée en bfcache** au lieu de bloquer la mise en cache, comme Safari le faisait déjà ([blink-dev, avr. 2026](https://groups.google.com/a/chromium.org/g/blink-dev/c/52nlr8z3Png)).                                                                                                                                                         | ZIK réagit à `visibilitychange`. Ajouter `pageshow` avec `event.persisted`, qui force une reconnexion et une resynchronisation de l'état.                                                                                                                                                                                                                     |
| **Socket.io Connection State Recovery** | Natif depuis 4.6 avec l'adaptateur mémoire. Rejoue les paquets manqués pendant `maxDisconnectionDuration`. N'est « pas toujours réussi » et ne survit pas à un redémarrage du process ([doc](https://socket.io/docs/v4/connection-state-recovery/)).                                                                                                                              | Utile pour les micro-coupures wifi des 2 000 téléphones (rooms et `data` restaurés). Garder `skipMiddlewares:false`. Le client doit toujours redemander l'état complet. À tester sous charge (mémoire tampon par socket).                                                                                                                                     |
| **Web Push iOS**                        | Depuis 16.4, **web app installée uniquement**. Declarative Web Push depuis Safari 18.4. Depuis iOS 26, tout site ajouté à l'écran d'accueil s'ouvre en web app, même sans manifest ([firt.dev, oct. 2026](https://firt.dev/notes/pwa-ios/), [heise](https://heise.de/-10749652), [WebKit](https://webkit.org/?p=16535)).                                                          | Pour les organisateurs Pro, l'installation reste manuelle, sans bannière : un petit guide « Ajouter à l'écran d'accueil » suffit. Le push vers les joueurs n'apporte rien à une soirée.                                                                                                                                                                       |
| **Fullscreen**                          | Toujours **non supporté sur iPhone** (seulement iPad, depuis iOS 8) ; Baseline « limited » ([features](https://web-platform-dx.github.io/web-features-explorer/features/fullscreen)).                                                                                                                                                                                             | Côté TV (Chrome, Android TV, PC), ça marche. Sur iPhone, compter sur la web app installée (`display: standalone`).                                                                                                                                                                                                                                            |
| **Media Session**                       | iOS ≥ 15.                                                                                                                                                                                                                                                                                                                                                                         | Déjà fait (`mediaSession.js`).                                                                                                                                                                                                                                                                                                                                |
| **Autoplay audio**                      | Toujours un geste requis sur Safari, et iOS coupe l'audio en arrière-plan d'une web app ([forum Apple](https://developer.apple.com/forums/thread/762582)).                                                                                                                                                                                                                        | Garder l'écran « Lancer » sur la TV, débloquer l'`AudioContext` au premier tap, et détecter `play()` rejeté pour afficher « Toucher pour reprendre ».                                                                                                                                                                                                         |
| **WebTransport**                        | **Baseline depuis le 24 mars 2026** (Safari et iOS 26.4) ([features](https://web-platform-dx.github.io/web-features-explorer/features/webtransport/)).                                                                                                                                                                                                                            | **Pas prêt pour ZIK** : iOS < 26.4 encore répandu, réseaux de bars et campings qui filtrent l'UDP/QUIC, et rien de mûr côté serveur Node. Socket.io fait déjà mieux pour 2 000 téléphones, grâce au repli long-polling. À revoir en 2028 (« widely available »).                                                                                              |

---

## 6. Erreurs côté client : maison ou Sentry

- **Maison (état actuel)** :
  - `hooks.client.js` `handleError` + `clientCrash.js` (validation, rate-limit, une ligne par pile) vers `ops.errors` et la sonde « Écrans du salon » ;
  - ce qu'il manque : `window.onerror` et `unhandledrejection` hors salon, et des `<svelte:boundary onerror>` autour des blocs à risque de la TV, de la régie et du téléphone. Un boundary attrape le rendu et les effets, **pas** les handlers d'événements ni les `setTimeout` ([doc](https://svelte.dev/docs/svelte/svelte-boundary/llms.txt)), d'où le besoin des deux. `transformError` existe côté SSR depuis Svelte 5.51.
- **Sentry auto-hébergé** : 16 Go de RAM + 16 Go de swap pour la version complète, environ 7 Go en `errors-only` ([ssdnodes, oct. 2026](https://www.ssdnodes.com/learn/self-hosted-error-tracking-sentry-alternatives)). **Disproportionné.**
- **Alternatives légères, compatibles avec le SDK Sentry** :
  - **GlitchTip** 7 : 256 à 512 Mo, PostgreSQL ≥ 15, template Railway ;
  - **Bugsink** : SQLite possible, environ 1 à 2 Go.

  Elles apportent le regroupement des erreurs, les source maps et le fil d'Ariane. Elles coûtent un service de plus et le SDK `@sentry/sveltekit` 11.23 côté client (environ 30 à 70 ko gzip).

- **Avis** : rester en maison. Ajouter les trois écouteurs globaux, des boundaries, un **identifiant de version et un code de salon** dans chaque rapport, la **dé-duplication par empreinte** (message + 1re ligne de pile) et l'**upload des source maps** au build pour résoudre les piles dans `/admin/statut`. GlitchTip seulement si le volume d'erreurs devient ingérable à la main.

---

## Ce que je ferais (classé gain/effort)

1. **Wake Lock + `pageshow`/bfcache + « toucher pour reprendre » l'audio** sur TV, régie et téléphones. Effort ½ à 1 jour, gain direct sur les soirées : écrans qui s'éteignent, sockets fermés au retour arrière, son bloqué.
2. **Machine à états explicite du salon** (table de transitions, testée exhaustivement ; XState 5 en option, pas la v6 bêta). Effort 2 à 3 jours, gain majeur : fiabilité, lisibilité, et c'est la base du diagramme vivant et du MCP.
3. **Journal d'événements du moteur** publié par `safe()` et le moteur (`diagnostics_channel`, anneau par salon, écriture par lots dans `ops.salon_events`), plus **pino** avec contexte `{salon, manche}` par `AsyncLocalStorage`. Effort 2 jours. Gain : chaque soirée devient lisible et filtrable.
4. **Rejeu d'une soirée en test Vitest** à partir de ce journal (réducteur pur). Effort 2 jours. Gain : un incident de prod devient un test de non-régression en une commande.
5. **Page `/admin/coeur`** : état agrégé chaque seconde, fil d'événements filtrable, diagramme de la machine avec la phase courante, pastilles des sondes. Le graphe animé des composants vient en bonus, pas en priorité. Effort 3 à 4 jours. Gain : surveillance en direct pendant une soirée, et l'effet « cœur » voulu par Théo.
6. **Serveur MCP interne en stdio, lecture seule** (salons, état sans réponses, événements, sondes, erreurs, machine), en appliquant les règles OWASP (données joueurs traitées comme non fiables). Effort 1 à 2 jours. Gain : l'agent de dev comprend et vérifie le moteur sans lire tout le repo.
7. **Erreurs client complétées** (`onerror`, `unhandledrejection`, boundaries, version, code de salon, empreinte, source maps) et **Connection State Recovery** Socket.io testée sous charge sur le staging. Effort 2 jours. Gain moyen mais régulier.
8. **Tracing Railway minimal** (spans SvelteKit + quelques spans manuels, échantillonnés, **sans** l'instrumentation Socket.io), d'abord sur le staging avec un test de charge. Effort 1 jour. Gain modeste, gratuit. À abandonner si le surcoût mesuré dépasse quelques %.

**À ne pas faire** :

- SigNoz, Uptrace, HyperDX ou LGTM en prod : trop lourds pour un développeur seul ;
- Sentry auto-hébergé ;
- `@socket.io/admin-ui`, abandonné depuis 2022 ;
- Stately Inspector hébergé en prod ;
- rrweb sur les téléphones ;
- WebTransport avant 2028 ;
- un cache de pages dans le service worker.

À noter : Node 22 arrive en fin de vie en avril 2027 (Node 24 LTS jusqu'en avril 2028 ; nouveau rythme d'une version par an à partir de Node 27, [nodejs.org](https://nodejs.org/en/blog/announcements/evolving-the-nodejs-release-schedule)). La montée vers Node 24 est à planifier avant mai 2027. Elle améliore aussi le coût d'`AsyncLocalStorage` d'environ 5 %.
