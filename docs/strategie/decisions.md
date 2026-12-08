# Journal des décisions

Décisions du board (`/board`) et de Théo, la plus récente en haut. Chaque entrée garde son critère d'arrêt pour qu'on sache quand revenir dessus.

## 07/12/2026 — /admin/coeur à côté de /admin/salons

**Décision de Théo** (QG) : le cœur reste la vue détaillée d'un salon ; /admin/salons garde la liste, les hôtes et le dépannage (pause, passer, chat). Déjà fait ainsi dans le lot 2b, rien à changer. Critère pour y revenir : l'admin en 9 espaces (lot 5), où la fusion sera plus simple.

## 07/12/2026 — Fonction Supabase `send-contact` gardée telle quelle

**Décision de Théo** (QG) : ne rien changer. La fonction reste déployée sans appelant, appelable avec la clé publique, et envoie un mail à Théo à chaque appel. Critère pour y revenir : des mails non sollicités qui arrivent par elle.

## 07/12/2026 — #682 fusionnée sans essai préalable sur le staging

Théo : « bah merge ». La migration de ménage du pouls (suppression d'`ops.admin_weekly_kpis` et des colonnes `north_*`) part dans develop sans essai à la main sur le staging : la CI l'applique, Claude relit les conseillers juste après. Critère pour y revenir : une migration appliquée par la CI qui échoue sur le staging.

## 06/12/2026 — Les comptes admin ne comptent pas dans les chiffres

Théo : « faut pas que je compte dans les abonnements ni dans les scores ». Les comptes `super_admin` sont retirés des 3 chiffres de la vision (soirées qu'ils animent, abonnements Pro). Sur 30 jours, ça retire 7 soirées réussies et 1 abonnement : les cibles restent les mêmes.

## 06/12/2026 — Cibles des 3 chiffres de la vision

**Décision de Théo** (carte, à partir des vrais chiffres de la prod du 6/11 au 6/12 : 1 185 soirées réussies, 22 organisateurs fidèles, environ 18 clients payants) : sur 30 jours, 1 200 soirées réussies (arrêter la baisse : 336 la semaine du 8/11, 201 celle du 29/11), 30 organisateurs fidèles (retrouver le pic de novembre, 10 par semaine), 25 clients payants (2 Pass 24 h de plus par semaine et 1 ou 2 Pro). Sur 7 jours : 280, 10, 6. Affichées dans le Cockpit. Critère pour y revenir : une cible tenue 4 semaines de suite, ou ratée de plus de moitié 4 semaines de suite.

## 06/12/2026 — Admin « régie » : maquette validée

**Décision de Théo** : l'admin de la vague 2 n'avait changé que de menu, il en veut une vraiment refaite. Il valide la direction « régie » (maquette `/mnt/project-files/admin-v3/`, Cockpit, En direct, Réparer, en PC et en 390 px) : soirées en mini-TV, boîte « À toi de jouer », 3 chiffres de la vision en grand avec leur courbe, parcours d'une soirée, heures de jeu et créneau calme pour livrer. Construite par lots, une PR chacun vers develop (1 base visuelle et Cockpit, 2 En direct, 3 Réparer). Pas d'entrée dans `/nouveautes` ni de montée de version pour l'admin. Critère d'arrêt : Théo trouve un écran refait moins pratique que l'ancien.

## 05/12/2026 — yt-dlp gardé pour les clips

**Décision de Théo** : yt-dlp reste en prod, seulement pour trouver les clips (recherche de la nuit et recherche de l'admin). Le son reste Deezer. Il trouvait encore 16 726 clips en 30 jours au 05/12 ; la note « bloqué à 100 % » était périmée. Le lot 7 (sortie de yt-dlp) est abandonné. Critère d'arrêt : YouTube le bloque pour de bon (plus de clip trouvé pendant une semaine).

## 05/12/2026 — Bac du disquaire : candidats du son préparés par Deezer seul

**Décision de Théo** : la préparation de nuit des candidats du son (admin, poste « Choisir le son ») tourne sur le serveur, la nuit et hors soirée, avec Deezer seul. Plus aucun candidat YouTube préparé (yt-dlp reste pour les clips, voir plus haut). Critère d'arrêt : trop de titres sans extrait Deezer pour remplir une soirée.

## 05/12/2026 — Soirée Pro : pas d'invitation à organiser sur les téléphones

**Décision de Théo** : dans une soirée ZIK Pro, la carte « Organiser ma soirée » est coupée par défaut sur les téléphones des joueurs (fin de partie et fin de soirée) ; un salon qui devient Pro en cours de soirée la retire aussi. Le lieu paie pour sa soirée, pas pour notre promo. Critère d'arrêt : un lieu Pro qui demande à l'allumer (réglage du lieu, avec migration).

## 05/12/2026 — Vague 2 : maquettes validées, révélation et boucle tranchées

**Décision de Théo** : maquettes moteur (avec le dossier d'appel), admin et révélation sans clip validées. Quand personne n'a trouvé, la TV montre le **pseudo seul** du joueur le plus proche, jamais ce qu'il a tapé. Boucle joueur → organisateur : rien sur la TV d'une soirée gratuite, l'invitation passe seulement par les téléphones. Texte de /confidentialite sur le journal des soirées validé. Critère d'arrêt : un joueur gêné d'être nommé « le plus proche » ; un organisateur qui veut l'invitation sur sa TV.

## 04/12/2026 — Réponses de Théo aux actions du 4 décembre

**Décision de Théo** (page de réponses https://claude.ai/artifact/1GBQvS7eX4ojwCuDasLFqt, plan https://claude.ai/artifact/2pBqpy2ary8JVh676NaA1i) :

- **Revanche depuis le récap d'une manche** : la partie coupée compte partout, profil et classement de soirée, comme « Terminer » (#608).
- **Script de seed du staging** : une vérification sur le staging en transaction annulée remplace le test Vitest, seulement pour `scripts/seed-staging.mjs` (outil de staging, jamais lancé sur la prod) (#606).
- **Vague 1 lancée** : suites de sécurité, urgences du moteur, lot 1 SEO, « S'inscrire » dans la barre, retrait de `/portfolio`, mesure anonyme des parcours (« tout suivre » pour juger chaque fonctionnalité), textes légaux et encart SACEM.
- **Mis de côté** : contact Deezer (pas avant la refonte du site), questions SACEM, avocat, catalogue sous licence ; prix et nouvelles offres attendent la décision sur la micro-entreprise.
- **Critère d'arrêt** : un retour d'organisateur qui conteste les points d'une partie coupée ; un seed qui casse le staging.

## 25/11/2026 — Compte supprimé : abonnement Pro résilié d'office

**Décision de Théo** : « faut que ça résilie direct […] mais faut le prévenir ». Supprimer son compte résilie tout abonnement ZIK Pro en cours chez Stripe, avec un avertissement dans la fenêtre de confirmation. Remboursement : rien d'automatique, les CGV s'appliquent (rétractation sous 14 jours remboursée au prorata, article 8). Critère d'arrêt : une réclamation d'un client qui n'avait pas compris la résiliation.

## 24/11/2026 — TV sans vidéo et repli sur ma sono : fiche validée

**Décision de Théo** (QG, 18:15) : « oui » aux quatre points de la fiche (`docs/specs/2026-11-24-musique-de-la-regie.md`, maquette https://claude.ai/artifact/ETZHspB9GR17cSjHgNZQDG) : maquette validée, « Passer sur ma sono » au tutoiement, retour au son de ZIK proposé par la régie et jamais automatique, identifiants Deezer du catalogue complétés en prod après un test sur le staging. Critère inchangé : la TV sans vidéo ne part qu'à 90 % de titres avec un extrait sûr.

## 24/11/2026 — Son des soirées : fiabilité d'abord

**Décision de Théo** :

- **Mode « Ta sono » refusé** : « ça enlève l'idée de simplifier l'organisation ». ZIK garde le son, tout reste clé en main.
- **Validé** : « tant qu'on casse pas le fonctionnement et que tout fonctionne toujours on peut faire ça ». Interrupteurs des sources du son dans l'admin (fait, #596), TV qui joue l'extrait plutôt que la vidéo, et un repli sur la sono de l'organisateur seulement en cas de panne (« ça peut être pratique pour les organisateurs »). Fiche et maquette du repli et de la TV à valider avant le code.
- **Critère d'arrêt** : la TV sans vidéo ne part pas tant qu'au moins 90 % des titres n'ont pas un extrait sûr ; tout retour d'une soirée cassée la remet en question.

## 24/11/2026 — Réponses de Théo depuis le QG en ligne

**Décision de Théo** :

- **Playlist trop courte** : « je valide les maquettes » (https://claude.ai/artifact/SFLPkkzpALduC8in64kTJm). Les manches suivent les titres, alerte orange à la création et dans la régie, rien n'est bloqué. Code : #589.
- **Retouches TV et story** : « je valide les maquettes » (https://claude.ai/artifact/GyTsB9S3gGdPACY8HxzeEJ). Un seul magenta sur la TV sans régie, « Nom de la soirée » facultatif sur la story. Code : #588.
- **Stripe 23.2.0** : « oui mais attention de pas avoir de version instable ou non fiable ». Sortie le 19/11 et elle change la version d'API Stripe (`2026-11-18.endive`) : on reste sur 23.1.0. Critère d'arrêt : reprise après le 03/12 si aucun correctif 23.2.x n'est sorti entre-temps, notes relues, Checkout, portail et webhooks vérifiés en mode test.

## 17/11/2026 — Plans de la ZIK TOWER validés

**Décision de Théo** : plans validés (« c'est pas mal, j'ai hâte de voir ça »). Le QG devient la ZIK TOWER, tout l'immeuble à ZIK. Le plan (`scripts/qg/public/tour/plan.js`, page `/plans.html`) est la source de vérité : la 3D se construit depuis lui et toute modif de structure ou de salle y est reportée. Salles de réunion = festivals, autres pièces = monde de la musique. Café du RDC ouvert au public sans accès au reste. Agents qui vivent (ascenseurs, balades là où ils ont le droit), lumière jour/nuit en temps réel, chaque pièce utile.

## 16/11/2026 — Feuille de match v3 validée

**Décision de Théo** : « oui tel quel et j'approuve la date aussi ». Vidéo montée sur une musique CC0, programmée le 22/11 à 18 h dans TikTok Studio (le clic final « Programmer » est à faire par Théo, refusé par le filtre de sécurité de Claude).

## 16/11/2026 — ZIK Pro en pleine soirée : maquette validée

**Décision de Théo** : « je valide tout ». Maquette « la jauge » (https://claude.ai/artifact/E2T27xQHBqxss5BGYmUEeb) avec ses 15 choix : prénoms de ceux qui attendent sur la régie, Soirée 24 h en un clic + lien abonnements, paiement sans fenêtre « Confirmer », compte déjà Pro = soirée Pro dès la connexion, « ZIK Pro activé » jusqu'à « Compris », pas de rang dans la file, « Tu entres si une place se libère. », TV au plus « N en attente », retour OAuth sur /pro.

## 16/11/2026 — Onglets de la régie validés

**Décision de Théo** : « je valide ! C'est bien plus propre qu'actuellement. » Onglets Direct, Joueurs et Réglages de la maquette avant-partie (https://claude.ai/artifact/8kDW3iEd9fTamoxy6A4Fn2), avec les 4 choix recommandés : joueurs avant équipes sur téléphone, gestes repliés sur la ligne d'un joueur, « Bonne réponse » sans pseudo, « a décroché » et plus de mot « salon » en régie. Titre remplacé marqué discrètement dans les titres joués.

## 16/11/2026 — Maquette fin de partie v2 validée

**Décision de Théo** : maquette validée (https://claude.ai/artifact/4fzYeHyZUxeaTPJGEAFpG5), story « bien mieux ». 1) la playlist jouée quitte la TV : oui. 2) « prix » pas compris : ce sont les mentions « le plus rapide », « le plus régulier », « meilleur joueur » ; choix du CEO : gardées en petites étiquettes sur le nom. 3) aplat plein écran du vainqueur seulement au podium de la soirée. Idée de Théo à cadrer plus tard : des « paramètres avancés » de soirée (sons, animations, compte à rebours…). 4) nom de la soirée en tête de la story : oui. 5) QR en grand sans fermeture automatique : oui.

## 16/11/2026 — Posts TikTok

**Décision de Théo** : carrousel « ces sons ont 30 ans » le 19/11 (un post part déjà le 16), avec une musique qui a 30 ans en 2026 : programmé par Claude le 19/11 à 18 h avec « Wannabe » (Spice Girls, 1996). « Feuille de match » validée, mais la musique doit être choisie et montée par nous dans la vidéo (les coupes hachaient la musique ajoutée dans TikTok) ; date fixée après le 19/11, en fonction du carrousel.

## 16/11/2026 — Réponses de Théo depuis le QG (matin)

**Release v3.32** : Théo n'attend pas ses tests humains (« techniquement ça fonctionne déjà ») : release maintenant, achat test et vraie soirée multi-téléphones après.

**Pro en pleine soirée** : Soirée 24 h en un clic depuis la régie, plus un lien vers les abonnements (/pro dans un nouvel onglet). Compte obligatoire pour payer. File d'attente des refusés : « tu entres si une place se libère ». Détail dans `docs/specs/2026-11-16-pro-en-pleine-soiree.md`.

**Régie, titre remplacé** : Théo doute de l'utilité d'un message en direct. Choix du CEO : pas d'alerte pendant la manche ; le titre remplacé est seulement marqué dans la liste des titres de la régie (« remplacé : illisible sur la TV »), pour que l'organisateur comprenne pourquoi il n'a pas joué.

**Maquette création et avant-partie** : validée, avec retouches : responsive et pas d'éléments trop gros (surtout quand les 200+ playlists publiques sont dépliées), sélection de base retirée complètement, lobby TV qui tient avec beaucoup de joueurs, décompte sans « Montez le son » (le son sort de la TV, pas des téléphones), téléphone qui scrolle au-delà de 3 équipes, autres onglets de la régie à montrer.

**Maquette fin de partie et Rejouer** : téléphone, régie, Rejouer et entracte validés. À reprendre : écran TV de fin un peu chargé, bouton de la régie pour afficher le QR en grand sur la TV, story à partager à refaire (« horrible »), podium TV trop simple (le téléphone est nickel).

**Promo** : vidéo « vraie partie » abandonnée (une manche est trop longue, pas assez dynamique). DA réseaux « Colle & magenta » validée, carrousel validé. Vidéo « Feuille de match » validée, en ajoutant à la fin que c'est le multijoueur. Chaque post reste validé par Théo avant planification (vidéo, légende, date).

## 16/11/2026 — Retours sur le lot 1 promo

**Décision de Théo** : quiz emojis abandonné (format jugé nul). Vidéo de vraie partie : trop lente, il faut le vrai son de la partie, 15-25 s sans moment plat. Carrousel « ces sons ont 30 ans » : bonne idée, à restyler avec plus de pâte ZIK. Une DA réseaux propre à ZIK est en cours (Nina).

## 15/11/2026 — Promo sans visage

**Décision de Théo** : pas de face caméra, pas de proches ni de clients filmés, pas d'outil payant. Compte ZIK sur TikTok. Moins de vidéos (avant : une tous les 2 jours) mais vraiment qualitatives et originales, qui changent d'une fois à l'autre. Vidéos d'écran seulement (ni mains ni voix). Lien en bio impossible (compte non entreprise). Les posts sont planifiés directement dans TikTok par Claude avec Claude in Chrome, chaque post validé par Théo avant (vidéo, légende, date).

## 15/11/2026 — Vidéos promo : on arrête les montages animés

**Décision de Théo** : la DA des vidéos montées (Remotion, captures animées, bar 3D) ne fonctionne pas : toutes pareilles, pas assez humaines, « ça se voit qu'on les a faites avec Claude ». V1 et V2 non postées. Nouvelle stratégie (Clara) : formats humains et variés filmés au téléphone (vraie soirée, chante-la faux, coulisses du dev solo, bar client, duel de générations, réponses aux commentaires), Claude écrit idées, accroches, scripts, sous-titres et monte léger. Questions de tournage dans À trancher.

## 15/11/2026 — Posts LinkedIn

**Décision de Théo** : seul le post « cap des 1 000 inscrits » (ton naturel) est retenu, publié par Théo sur son compte. Pas de posts techniques pour l'instant.

## 15/11/2026 — Intégration des pages refaites

**Décision de Théo** : en-tête unique « bandeau TV » sur les pages refaites (plus de barre arrondie, trop classique : ZIK doit être plus original), avec Connexion et avatar (compte facultatif, profil par partie à venir). Il laisse à Claude les choix techniques : vidéos dans le dépôt après compression ; fond animé WebGL et page du bar 3D à une release suivante si pas assez testés, sans casser la cohérence entre pages. Stripe connecté dans Claude Code.

## 15/11/2026 — Maquettes validées

**Décision de Théo** : maquettes validées pour le code : accueil v2 « Un immeuble, deux façons de jouer » (https://claude.ai/artifact/X83DboZRQimzda7M5cRiBy, retouche demandée : mettre en forme le bloc « Le blind test musical, gratuit et sans appli »), /pro et /pro/merci (https://claude.ai/artifact/WZhgyaL7hgzjBX7fMPpmvu, sans promesses de fonctions futures), /soiree (https://claude.ai/artifact/BuH2PVJ6Qe3Eni5H81AXZu).

## 15/11/2026 — Réponses de Théo depuis le QG

**Décision de Théo** : les 7 sons du plan promo sont validés ; post LinkedIn sur son compte personnel, général (cap des inscrits) puis un plus technique ; script de prise de vue d'un salon sur le staging validé ; routine quotidienne `/operations suite` dans le cloud : oui ; règle « soirée réussie d'abord » confirmée. Instagram : création refusée, à retenter ; YouTube Shorts à ajouter.

## 15/11/2026 — Charte v2 et refonte des pages ZIK Soirée

**Décision de Théo** : la maquette `/soiree` (bar 3D, vidéo au scroll, 10 sections animées) devient la direction de style de tout le site et la future page principale du mode soirée. `DESIGN.md` v2 en découle. Ton mixte : tu pour les joueurs, l'accueil, la création et la régie ; vous sur `/pro` et `/soiree` ; vous pluriel sur la TV. Univers ZIK Soirée toujours sombre. Aucune release (dont la v3.32, #428) avant la refonte, maquette validée d'abord, page par page : accueil, `/pro`, `/soiree`, création et avant-partie (TV, téléphone, régie), passage en ZIK Pro en pleine soirée, fin de partie et « Rejouer », régie.

**Critère d'arrêt** : si une maquette est refusée deux fois, on revient à la fiche avec l'équipe Produit avant d'en refaire une.

## 15/11/2026 — Vision et direction de ZIK

**Décision de Théo** : ZIK Soirée pour tous (groupes et pros) est le produit jusqu'en mai 2027 ; le jeu en ligne est maintenu sans nouveau chantier. Trois chiffres à égalité : soirées réussies, organisateurs fidèles, clients payants. Ton : pro côté organisateur, festif côté joueurs. Porte concept : tout ce qui se voit est validé sur fiche et maquette avant le code. Détail : `docs/strategie/vision.md`.

**Confirmé par Théo le 15/11** : en cas de conflit entre les chiffres, la soirée réussie d'abord. **Proposé par Claude** : tutoiement partout (remplacé le 15/11 par le ton mixte) ; nouvel agent `animation` (gardien du fun) dans l'équipe Produit.

**Critère d'arrêt** : revue au `/board` mensuel. Si aucun des trois chiffres n'a progressé au 15/02/2027, on revoit la direction.

## 15/11/2026 — Que faire de la v3.32 refusée ?

**Question** : faut-il sortir la v3.32 après des retouches ciblées, ou la retravailler plus en profondeur avant toute mise en prod ?

**Recommandation du board** : option B, porte réduite.

- **Tout de suite** : B1 (téléphone bloqué une manche après une coupure, déjà en prod) en hotfix sur `master`.
- **Dans la porte de la v3.32** :
  - B2 et B3 (reconnexion), avec e2e ;
  - version de `phone.css` ;
  - plafond de `reclaim` et sauvegarde du jeton ;
  - `httpLookups` ;
  - TV de fin de partie sans les réglages de l'hôte ;
  - « JOUEREN LIGNE » ;
  - texte de `/soiree` aligné sur la reprise de place.
- **Recette** à plus de 12 téléphones, dont un vrai iPhone.
- **Lot « expérience »** (fun, textes, UI, gérant sur téléphone, story, vente) : v3.33, cadrée par `/produit`, qui commence par la colonne `regie_seen`.

Détail : `docs/reunions/2026-11-15-revue-v3.32/synthese.md`.

**Votes** : B 7/7 aux deux tours. Le CFO, le CPO, le CMO et le client Pro ont réduit leur porte au tour 2, au vu des chiffres de prod : 18 refus à 12 joueurs, sans achat, et 0,8 % des visites Google sur `/salon`.

**Arguments décisifs** :

- Avocat : B1 était déjà en prod.
- Analyste : 62 % des arrivées Google se font sur `/`.
- CTO : moins de code d'un coup dans `join.js` et `playerEvents.js`.

**Désaccords restants** :

- Message au 13ᵉ joueur dans la porte : oui pour le CTO et le COO, non pour les cinq autres.
- Le lot « expérience » ne répond qu'en v3.33 à la demande de Théo.

**Critère d'arrêt** : si les arrivées Google sur `/` baissent de plus de 20 % dans les 7 jours après la release, on remet l'ancien accueil sur `/`.

**Décision de Théo** (15/11) :

- Option B : fiabilité d'abord, expérience en v3.33.
- Le pass à 7,90 € devient « Pass 24 h », prix inchangé (v3.33).
- Charte : on aligne DESIGN.md sur le code (sombre, ombres). La direction de ZIK, les agents et le QG sont retravaillés le 16/11, avant d'écrire la charte.
- Encore à décider, pour la v3.33 : ligne ZIK sur la TV gratuite, nom du lieu sur la story, adresse courte, source Stripe.

## 13/11/2026 — Offre payante pour les particuliers ?

**Question** : faut-il lancer une offre payante pour les particuliers qui jouent à la maison, distincte de ZIK Pro ?

**Recommandation du board** (unanime au tour 2) : option 3. Pas d'abonnement « Maison » maintenant, pas de fonctions « maison » gratuites. On rend le pass « Soirée » (7,90 €) visible pour les groupes : anniversaires, associations, soirées entre amis. Ça passe par une page dédiée et un texte, avec une source « maison » enregistrée dans les métadonnées Stripe pour mesurer les ventes. Rien n'est codé dans le salon.

**Votes** : option 3 : 7 sur 7 · option 2 (abonnement Maison) : 0 · option 4 (gratuit) : 0. Au tour 2, le CPO et le CMO ont retiré la playlist des invités de leur condition, et le CMO a renoncé à un pass moins cher.

**Arguments décisifs**

- CTO : `isPro()` ne gère qu'un droit par compte. Un abonnement « Maison » demande des niveaux de droits et touche à l'argent réel (1 à 2 semaines). La playlist des invités, ajoutée en pleine partie, va contre la règle « aucun appel YouTube côté serveur pendant une partie ». Piste à faire valider : les invités ajoutent leurs titres seulement dans le salon d'attente.
- CFO : 4 mensuels sur 5 animent des salons de 1 à 3 joueurs. Une formule à 3 à 5 € les ferait descendre, et le revenu mensuel passerait d'environ 95 € à environ 40 €.
- Chiffres de la base : les 9 acheteurs du pass sont des groupes de 7 à 13 joueurs, souvent à la limite des 12, et 6 sur 9 reviennent sur plusieurs jours. Le pass marche déjà pour eux.

**Désaccords restants** : seuil de réouverture (8 ou 10 pass par mois, 4 semaines ou 2 mois). La place de la playlist des invités : réservée aux formules payantes (CPO, CFO) ou à cadrer d'abord (CTO, COO, avocat).

**Test le moins cher** : la page « soirée de groupe » avec la source « maison » dans Stripe, pendant 4 semaines.

**Critère d'arrêt** : on ne rouvre l'abonnement « Maison » que si le pass dépasse 10 ventes par mois pendant 2 mois (à partir du 14/01/2027), sans qu'aucun mensuel ne résilie. La playlist des invités attend la phase 3 de fiabilité et un plan de l'architecte sans appel YouTube pendant la partie.

**Décision de Théo** (13/11) : rien pour l'instant. On suit le plan en cours, qui a déjà sa liste de tâches. La question revient dans 2 mois.
