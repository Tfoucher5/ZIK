# Chantiers

Ce qui est en cours et ce qui reste à faire, affiché dans le QG (bloc « Chantiers »). Tenu à jour par Claude à chaque lancement, rendu ou fusion. Une section par chantier, le plus important en haut :

```
## Titre
- **Statut** : en cours | à faire | fait
- **Équipe** : …
- **Prochaine étape** : …
```

Un chantier fini passe en `fait`, puis est retiré à la release suivante.

## Admin « régie » (maquette validée par Théo le 06/12)

- **Statut** : en cours
- **Équipe** : Technique
- **Prochaine étape** : lot 1 base visuelle et Cockpit fusionné (#673), lot 2 En direct (#674), lot 3 Réparer › Choisir le son fusionné (#675), vérifié sur le staging ; Réparer › Signalements fusionné (#676) ; cibles des 3 chiffres (#679) et page Chiffres sans comptes admin (#680) fusionnées dans develop, partiront avec la prochaine release ; 07/12 : ménage de l'étoile polaire (`ops.admin_weekly_kpis` et colonnes `north_*` du pouls supprimées), PR `chore/pouls-sans-etoile-polaire` ; #682 fusionné ; 08/12 : comptes admin retirés du pouls et du parcours anonyme (PR `fix/pouls-sans-comptes-admin`) ; 09/12 : comptes admin retirés des 4 courbes « Les 7 derniers jours » (PR `fix/courbes-sans-comptes-admin`) ; #696 fusionné le 10/12 ; 10/12 : admins retirés de l'audience, des cohortes, de la répartition et du « Zikle du jour » (PR `fix/audience-sans-comptes-admin`) ; reste : vérifier la page Chiffres sur le staging (connexion admin)

## Vague 2 (maquettes validées par Théo le 05/12)

- **Statut** : en cours
- **Équipe** : Technique
- **Prochaine étape** : 7 lots, une PR chacun vers develop : (1) journal de salon et dossier d'appel, fusionné (#641) ; (2) Admin › Appels (#642) et /admin/coeur (#643) fusionnés ; (3) révélation sans clip fusionnée (#644, #645) ; (4) boucle joueur vers organisateur (rien sur la TV) : invitation sur les téléphones fusionnée (#646), arrivée et playlists partagées fusionnées (#647) ; (5) admin : 5a navigation en 9 espaces et Ctrl+K fusionné (#648, correctif #649), 5b Catalogue › Titres fusionné (#650), 5c poste du son : 5c-1 candidats préparés la nuit par Deezer seul (décision du 05/12) fusionné (#651), 5c-2 l'écran du poste fusionné (#652) ; (6) moteur étapes 2 et 3 : 2a contrat des messages fusionné (#653), 2b rechargement sûr de la TV et de la régie fusionné (#654), 2c attaque automatique par rôle fusionnée (#655), 2d vérification des types du moteur fusionnée (#656) ; étape 3 noyau : 3a heure et hasard du moteur fusionnée (#657, #659), 3b forme de l'état déclarée (#661), 3c minuteurs en données (#663), 3d table des phases (#664), 3f test de modèle fast-check et panne de musique sans manche fantôme (#666), 3g trous pendant la recherche d'un titre (#667), 3h extrait joué sous la pause (#668), 3e-1 file de commandes par salon `SalonActor` (#669), 3e-2 minuteurs dans la file (#670), 3e-3 renvoi sûr par `cmdId` côté serveur (#671), 3e-4 renvoi des réponses tapées depuis les téléphones (#672, buzz exclu après relecture), puis des commandes de la TV et de la régie (#677), release v3.39.0 prête, en attente de l'OK de Théo ; (7) yt-dlp gardé pour les clips (Théo, 05/12), lot abandonné

## Vague 1 (validée par Théo le 04/12)

- **Statut** : en cours
- **Équipe** : Technique
- **Prochaine étape** : fusionnés dans develop le 04/12 : revanche (#608), textes légaux et musique (#630), moteur étape 0 (#631), SEO lot 1 (#632), un salon à la fois par socket (#634), mesure d'audience (#633, vérifiée sur le staging), moteur étape 1 (#635, écran allumé, retour arrière iOS, garde-fous CI). Restent : redirection 301 chez IONOS (Claude in Chrome non connecté), budget par adresse de la mesure à vérifier depuis un seul poste, vrais téléphones (iOS, Android) pour l'écran allumé, relecture juridique de /confidentialite, puis release

## Pannes de soirée signalées (compte rendu du 23/11)

- **Statut** : en cours
- **Équipe** : Technique puis Opérations
- **Prochaine étape** : « musique muette sur la TV » (19/11) corrigé et en prod en v3.34.0 (#571, TV rechargée reprend le titre en cours, pause tenue) ; scénario « TV rechargée » ajouté au staging ; « changement de playlist au podium » (21/11, Rom) : pas de bug serveur, la vraie gêne est une playlist de 3 titres pour 5 manches (voir chantier suivant) ; réponse à Rom à envoyer par Théo

## Dépendances et failles

- **Statut** : en cours
- **Équipe** : Technique
- **Prochaine étape** : 02/12 : staging de nouveau sain ; engine.io 6.6.12 en prod en v3.36.1 (scénario salon vert) ; kit 3.4.1 + adapter-node 6.0.6 fusionnés (#620, à la place de #610), scénario salon vert sur le staging (run 46841157599) ; 03/12 : engine.io 6.6.13 + socket.io-adapter 2.5.9 (faille haute de ws, déni de service mémoire), fusionné (#622), scénario salon vert sur le staging (run 47066270981), part à la prochaine release ; 04/12 : vite 8.4.0 seul (#624, à la place de #613), fusionné, scénario salon vert sur le staging (run 47297535762), part à la prochaine release ; 05/12 : fuzzy-toolkit 2.9.0 (à la place de #612), 15 150 scores identiques à 2.5.0 sur les titres du staging, fusionné (#637), scénario salon vert sur le staging après déploiement (run 47498886885, 7 min), part à la prochaine release ; 08/12 : tri des PR : globals, vitest, cross-spawn 7.1.2 (faille critique, dev seul, à la place de #629 qui visait `master`), vite 8.4.1 + nodemailer 10.6.3 + playwright + prettier (#690, à la place de #684), scénario salon vert sur le staging (run 48033637545) ; doc moteur fusionnée (#626) ; brouillon e2e #544 fermé ; 11/12 : fuzzy-toolkit 2.11.0 (à la place de #687), 78 000 résultats identiques à 2.9.0 sur les titres du staging, #698 ; 12/12 : `svelte-check` 4.7.9 et `typescript` 6.0.3 figés dans package.json (PR `chore/figer-svelte-check`) ; reste stripe 23.2.0 (#556), qui attend Théo

## Imports `#lib` (SvelteKit 3)

- **Statut** : fait
- **Équipe** : Technique
- **Prochaine étape** : #586 fusionné le 24/11 : `$lib` (option `alias` dépréciée par kit 3) remplacé par `#lib` dans 416 fichiers, aucun changement visible ; staging déployé, scénario salon vert (run 45356191490) ; part à la prochaine release

## Playlist trop courte pour la partie

- **Statut** : fait
- **Équipe** : Technique
- **Prochaine étape** : en prod en v3.35.0 (24/11) : les manches suivent les titres, alertes à la création et dans la régie ; état « court » non vu en vrai (aucune playlist de moins de 20 titres sur le staging), couvert par les tests ; réponse à Rom à envoyer par Théo

## Suites de « les manches suivent les titres »

- **Statut** : en cours
- **Équipe** : Technique
- **Prochaine étape** : 25/11 : total qui remonte quand un introuvable du lobby est retrouvé (#601), protection de `#lib/server` vérifiée ; 26/11 : reste annoncé au changement de playlist en pleine partie suit la nouvelle sélection (PR `fix/reste-changement-playlist`) ; #604 fusionné ; 27/11 : playlist de 3 titres du seed (#606, validée par Théo le 04/12) ; 28/11 : manches jouées enregistrées en base (#607, fusionné) ; 29/11 : revanche depuis le récap d'une manche ferme la partie coupée en base (#608) ; 04/12 : #606 fusionné ; Théo tranche, la partie coupée compte partout, classement de soirée compris (#608)

## Release v3.35.0

- **Statut** : fait
- **Équipe** : Opérations
- **Prochaine étape** : en prod le 24/11 à 12 h 50 (nom de la soirée, les manches suivent les titres, un seul magenta sur la TV, Rejoindre sur réseau lent, imports #lib) ; scénario salon 38/38, revue de sécurité sans faille

## Promo

- **Statut** : en cours
- **Équipe** : Marketing
- **Prochaine étape** : carrousel programmé le 19/11 à 18 h ; Feuille de match en brouillon TikTok (date 22/11 18 h), Théo la programme depuis Brouillons ; recommandation du 23/11 : 20 s d'une vraie soirée sur TikTok et Instagram

## Retouches après tests réels

- **Statut** : en cours
- **Équipe** : Produit puis Technique
- **Prochaine étape** : un seul magenta sur la TV sans régie et nom de la soirée sur la story en prod (v3.35.0), story à voir sur un vrai iPhone ; paramètres avancés de soirée (idée de Théo) à cadrer

## Statut micro-entreprise

- **Statut** : à faire
- **Équipe** : Théo
- **Prochaine étape** : reporté par Théo (voir « À trancher »)

## Équipe d'agents et QG

- **Statut** : fait
- **Équipe** : Technique
- **Prochaine étape** : 23/11 : 10 agents (support et juridique ajoutés), skills chefs retirés, QG en console de pilotage (une carte par instance, chronologie, flux filtrable)
