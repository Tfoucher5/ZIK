<script>
  import LegalPage from '#lib/components/legal/LegalPage.svelte';
  import MesureReglage from '#lib/components/legal/MesureReglage.svelte';
</script>

<svelte:head>
  <title>ZIK - Politique de Confidentialité</title>
  <meta name="description" content="Politique de confidentialité de ZIK, le blind test musical multijoueur en ligne. Données collectées, hébergement RGPD, droits des utilisateurs.">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="https://www.zik-music.fr/confidentialite">
</svelte:head>

<LegalPage title="Politique de confidentialité" updated="décembre 2026">
  <section>
    <h2>1. Responsable du traitement</h2>
    <p>Le responsable du traitement des donn&eacute;es personnelles collect&eacute;es sur <strong>www.zik-music.fr</strong> est Th&eacute;o Foucher.</p>
  </section>

  <section>
    <h2>2. Donn&eacute;es collect&eacute;es</h2>
    <p>Lors de la cr&eacute;ation d&rsquo;un compte, ZIK collecte les donn&eacute;es suivantes&nbsp;:</p>
    <ul>
      <li>Adresse e-mail et pseudonyme choisi</li>
      <li>Avatar (g&eacute;n&eacute;r&eacute; automatiquement via DiceBear ou t&eacute;l&eacute;vers&eacute; par l&rsquo;utilisateur)</li>
      <li>Scores de parties et statistiques de jeu (points ELO, nombre de parties, meilleurs scores)</li>
      <li>Playlists et rooms cr&eacute;&eacute;es par l&rsquo;utilisateur</li>
      <li>Relations sociales entre comptes&nbsp;: abonnements et liens d&rsquo;amiti&eacute; (demandes envoy&eacute;es, accept&eacute;es ou refus&eacute;es)</li>
      <li>Notifications internes li&eacute;es &agrave; ces fonctionnalit&eacute;s (demandes d&rsquo;amis, invitations &agrave; rejoindre une room)</li>
      <li>Pr&eacute;f&eacute;rence de confidentialit&eacute; du profil (public ou priv&eacute;)</li>
    </ul>
    <p>En mode invit&eacute;, aucune donn&eacute;e personnelle n&rsquo;est enregistr&eacute;e de fa&ccedil;on permanente en base de donn&eacute;es. Seul un pseudo temporaire est utilis&eacute; le temps de la session de jeu.</p>
    <p>En ZIK Soir&eacute;e, le serveur tient un journal de chaque soir&eacute;e pour aider l&rsquo;organisateur en cas de probl&egrave;me&nbsp;: arriv&eacute;es et d&eacute;parts des &eacute;crans et des t&eacute;l&eacute;phones avec le pseudo du joueur, manches, podium, pauses, pannes, et messages &eacute;chang&eacute;s avec notre assistance. Il ne contient ni adresse e-mail, ni adresse IP, ni les r&eacute;ponses tap&eacute;es par les joueurs.</p>
  </section>

  <section>
    <h2>3. Finalit&eacute;s du traitement</h2>
    <p>Vos donn&eacute;es sont utilis&eacute;es exclusivement pour&nbsp;:</p>
    <ul>
      <li>G&eacute;rer votre compte et votre authentification</li>
      <li>Afficher votre profil public (si non pass&eacute; en priv&eacute;)</li>
      <li>Calculer et afficher les classements ELO et hebdomadaires</li>
      <li>Sauvegarder vos playlists et rooms personnalis&eacute;es</li>
      <li>Afficher les statistiques de jeu sur votre profil</li>
      <li>Faire fonctionner les fonctionnalit&eacute;s sociales&nbsp;: abonnements, amis, invitations &agrave; jouer et notifications associ&eacute;es</li>
      <li>Aider les organisateurs de ZIK Soir&eacute;e pendant et apr&egrave;s leur soir&eacute;e (journal de soir&eacute;e, appels &agrave; l&rsquo;assistance)</li>
      <li>Produire des statistiques anonymes de fr&eacute;quentation pour am&eacute;liorer le site (voir la section 5bis)</li>
    </ul>
    <p>Vos donn&eacute;es ne sont <strong>jamais vendues</strong> &agrave; des tiers, ni utilis&eacute;es &agrave; des fins publicitaires.</p>
  </section>

  <section>
    <h2>4. H&eacute;bergement et s&eacute;curit&eacute;</h2>
    <p>Le serveur de l&rsquo;application est h&eacute;berg&eacute; sur <strong>Railway</strong> (<a href="https://railway.app" target="_blank" rel="noopener noreferrer">railway.app</a>). Les donn&eacute;es sont h&eacute;berg&eacute;es sur <strong>Supabase</strong> (infrastructure PostgreSQL s&eacute;curis&eacute;e, conforme RGPD, h&eacute;berg&eacute;e en Union Europ&eacute;enne). L&rsquo;authentification est g&eacute;r&eacute;e par Supabase Auth, qui int&egrave;gre le chiffrement des mots de passe (bcrypt) et la gestion s&eacute;curis&eacute;e des sessions JWT.</p>
    <p>Toutes les communications entre votre navigateur et nos serveurs sont chiffr&eacute;es via <strong>HTTPS/TLS</strong>.</p>
    <p>L&rsquo;acc&egrave;s &agrave; la base de donn&eacute;es est prot&eacute;g&eacute; par des politiques de s&eacute;curit&eacute; au niveau des lignes (Row Level Security &mdash; RLS), garantissant qu&rsquo;un utilisateur ne peut acc&eacute;der qu&rsquo;&agrave; ses propres donn&eacute;es priv&eacute;es.</p>
  </section>

  <section>
    <h2>5. Cookies et stockage local</h2>
    <p>ZIK utilise le <strong>stockage local</strong> du navigateur (<code>localStorage</code> et <code>sessionStorage</code>) uniquement pour&nbsp;:</p>
    <ul>
      <li>Vos pr&eacute;f&eacute;rences d&rsquo;interface (volume par d&eacute;faut, animations activ&eacute;es ou non, th&egrave;me)</li>
      <li>Votre session de connexion Supabase (jeton d&rsquo;authentification)</li>
      <li>Votre pseudo d&rsquo;invit&eacute; pour pr&eacute;remplir le formulaire de jeu lors d&rsquo;une prochaine visite</li>
      <li>En Mode Salon&nbsp;: le code salon et le pseudo saisis lors de votre derni&egrave;re session, pour pr&eacute;remplir le formulaire. Ces donn&eacute;es restent exclusivement sur votre appareil et ne sont jamais transmises &agrave; nos serveurs.</li>
      <li>La mesure d&rsquo;audience anonyme (section 5bis)&nbsp;: un identifiant tir&eacute; au hasard (<code>zik_mesure_id</code>) et un identifiant de visite effac&eacute; &agrave; la fermeture de l&rsquo;onglet</li>
    </ul>
    <p>Un unique cookie, <code>zik_src</code>, est d&eacute;pos&eacute; lors de votre premi&egrave;re visite. Il ne contient qu&rsquo;un indicateur de passage, sans identifiant&nbsp;: il sert uniquement &agrave; savoir combien de personnes arrivent sur le site et depuis quel canal (moteur de recherche, r&eacute;seau social, lien direct). Aucune adresse IP, aucun profil et aucune donn&eacute;e permettant de vous reconna&icirc;tre n&rsquo;est conserv&eacute;e, et cette mesure d&rsquo;audience reste strictement interne &agrave; ZIK.</p>
    <p><strong>ZIK n&rsquo;affiche aucune publicit&eacute;</strong> et ne d&eacute;pose aucun cookie publicitaire. Aucun cookie de tracking ou d&rsquo;analyse tiers n&rsquo;est utilis&eacute; sur ZIK.</p>
  </section>

  <section>
    <h2>5bis. Mesure d&rsquo;audience anonyme</h2>
    <p>Pour savoir quelles pages et quelles fonctionnalit&eacute;s servent vraiment, et o&ugrave; les visiteurs rencontrent des difficult&eacute;s, ZIK mesure lui-m&ecirc;me la fr&eacute;quentation du site, sans aucun outil tiers. Ces statistiques servent uniquement &agrave; ZIK, ne sont recoup&eacute;es avec aucun autre traitement et ne suivent pas votre navigation sur d&rsquo;autres sites.</p>
    <ul>
      <li><strong>Ce qui est enregistr&eacute;&nbsp;:</strong> les pages consult&eacute;es (sans code de soir&eacute;e, pseudo ni identifiant dans l&rsquo;adresse), les liens et boutons utilis&eacute;s, le temps pass&eacute; sur une page, l&rsquo;ouverture et la r&eacute;ussite d&rsquo;une inscription, une connexion r&eacute;ussie, l&rsquo;ouverture et la r&eacute;ussite d&rsquo;un paiement, les &eacute;crans d&rsquo;erreur affich&eacute;s, les grandes &eacute;tapes d&rsquo;une soir&eacute;e (cr&eacute;ation, premi&egrave;re musique, fin ou abandon d&rsquo;une partie, nouvelle partie), l&rsquo;arriv&eacute;e par le QR code et l&rsquo;entr&eacute;e ou la reconnexion d&rsquo;un joueur, le canal d&rsquo;arriv&eacute;e (nom du site d&rsquo;origine, moteur de recherche, r&eacute;seau social, QR code d&rsquo;une soir&eacute;e, lien direct), le type d&rsquo;appareil (t&eacute;l&eacute;phone, tablette, ordinateur) et la version du site.</li>
      <li><strong>Ce qui n&rsquo;est jamais enregistr&eacute;&nbsp;:</strong> votre adresse IP, une empreinte de votre navigateur, ce que vous tapez (r&eacute;ponses, pseudo, e-mail) et votre compte. L&rsquo;identifiant de mesure est tir&eacute; au hasard et n&rsquo;est jamais reli&eacute; &agrave; votre compte ZIK.</li>
      <li><strong>Dur&eacute;es&nbsp;:</strong> l&rsquo;identifiant de mesure expire 13 mois apr&egrave;s sa cr&eacute;ation, sans &ecirc;tre prolong&eacute; par vos visites. Le d&eacute;tail des &eacute;v&eacute;nements est effac&eacute; apr&egrave;s 90 jours&nbsp;; seuls des totaux par jour, sans identifiant, sont gard&eacute;s 25 mois.</li>
    </ul>
    <p>Vous pouvez vous opposer &agrave; cette mesure &agrave; tout moment&nbsp;: d&eacute;cochez la case ci-dessous, l&rsquo;envoi s&rsquo;arr&ecirc;te sur ce navigateur et l&rsquo;identifiant est effac&eacute;.</p>
    <MesureReglage />
  </section>

  <section>
    <h2>6. Services tiers</h2>
    <p>ZIK int&egrave;gre les services tiers suivants, chacun soumis &agrave; sa propre politique de confidentialit&eacute;&nbsp;:</p>
    <ul>
      <li><strong>YouTube IFrame API</strong> (Google LLC) &mdash; lecture de la musique sur l&rsquo;&eacute;cran TV de ZIK Soir&eacute;e, et aper&ccedil;u des vid&eacute;os dans l&rsquo;&eacute;diteur de playlists. Le navigateur concern&eacute; &eacute;tablit une connexion avec les serveurs de YouTube, qui peut d&eacute;poser ses propres cookies selon vos param&egrave;tres Google.</li>
      <li><strong>Deezer</strong> &mdash; extraits musicaux de 30&nbsp;secondes du jeu en ligne, de Zikle et du secours de ZIK Soir&eacute;e, pochettes et photos d&rsquo;artistes, import de playlists pour tous les utilisateurs connect&eacute;s (nom de la piste et artiste uniquement, aucune donn&eacute;e de lecture partag&eacute;e). Pour Zikle, l&rsquo;&eacute;diteur de playlists, le secours de ZIK Soir&eacute;e et les images, votre navigateur charge les fichiers directement depuis les serveurs de Deezer, qui re&ccedil;oivent alors votre adresse IP. Dans le jeu en ligne, l&rsquo;extrait passe par le serveur de ZIK.</li>
      <li><strong>Apple (iTunes)</strong> &mdash; extraits de 30&nbsp;secondes en secours quand Deezer n&rsquo;a pas le titre, et pochettes. Les images, et les extraits de Zikle, de l&rsquo;&eacute;diteur de playlists et du secours de ZIK Soir&eacute;e, sont charg&eacute;s par votre navigateur depuis les serveurs d&rsquo;Apple, qui re&ccedil;oivent alors votre adresse IP.</li>
      <li><strong>Spotify Web API</strong> &mdash; import de playlists r&eacute;serv&eacute; &agrave; l&rsquo;&eacute;diteur du site en raison des restrictions du mode d&eacute;veloppeur Spotify (seuls les comptes explicitement autoris&eacute;s dans le tableau de bord Spotify Developer peuvent utiliser cette fonctionnalit&eacute;)</li>
      <li><strong>Stripe</strong> (Stripe Payments Europe Ltd) &mdash; paiement de ZIK Pro. Stripe re&ccedil;oit votre e-mail, vos informations de facturation et de paiement&nbsp;; ZIK n&rsquo;a jamais acc&egrave;s &agrave; votre num&eacute;ro de carte. Les factures sont conserv&eacute;es 10 ans (obligation comptable).</li>
      <li><strong>DiceBear</strong> &mdash; g&eacute;n&eacute;ration d&rsquo;avatars via URL (aucune donn&eacute;e personnelle envoy&eacute;e)</li>
      <li><strong>Discord</strong> &mdash; le bot Discord ZIK acc&egrave;de &agrave; votre identifiant Discord uniquement lors d&rsquo;une liaison volontaire de compte (commande <code>/link</code>). Cet identifiant est stock&eacute; dans la base Supabase exclusivement pour associ&eacute; votre compte ZIK &agrave; votre compte Discord et afficher vos stats depuis Discord. Il n&rsquo;est pas partag&eacute; avec des tiers.</li>
    </ul>
  </section>

  <section>
    <h2>6bis. Bot Discord ZIK</h2>
    <p>Le bot Discord ZIK est un service optionnel accessible depuis le serveur Discord officiel. Il permet de consulter des statistiques, le classement et d&rsquo;organiser des blind tests vocaux directement dans Discord.</p>
    <p><strong>Donn&eacute;es trait&eacute;es par le bot&nbsp;:</strong></p>
    <ul>
      <li>Identifiant Discord (snowflake) &mdash; collect&eacute; uniquement lors de la liaison volontaire de compte via <code>/link</code></li>
      <li>Pseudo ZIK et statistiques de jeu &mdash; lus depuis la base de donn&eacute;es Supabase pour r&eacute;pondre aux commandes</li>
    </ul>
    <p>Le bot <strong>ne stocke aucune donn&eacute;e Discord en dehors de l&rsquo;identifiant de liaison</strong>, ne lit pas les messages priv&eacute;s, et n&rsquo;a acc&egrave;s qu&rsquo;aux serveurs o&ugrave; il est explicitement invit&eacute;. Vous pouvez d&eacute;lier votre compte &agrave; tout moment depuis vos <a href="/settings">Param&egrave;tres</a>.</p>
  </section>

  <section>
    <h2>7. Vos droits (RGPD)</h2>
    <p>Conform&eacute;ment au R&egrave;glement G&eacute;n&eacute;ral sur la Protection des Donn&eacute;es (RGPD &mdash; R&egrave;glement UE 2016/679), vous disposez des droits suivants&nbsp;:</p>
    <ul>
      <li><strong>Droit d&rsquo;acc&egrave;s</strong>&nbsp;: obtenir une copie des donn&eacute;es vous concernant</li>
      <li><strong>Droit de rectification</strong>&nbsp;: corriger des donn&eacute;es inexactes (modifiable depuis le <a href="/profile">Profil</a> et les <a href="/settings">Param&egrave;tres</a>)</li>
      <li><strong>Droit &agrave; l&rsquo;effacement</strong>&nbsp;: supprimer votre compte et toutes vos donn&eacute;es</li>
      <li><strong>Droit &agrave; la portabilit&eacute;</strong>&nbsp;: obtenir vos donn&eacute;es dans un format lisible</li>
      <li><strong>Droit d&rsquo;opposition</strong>&nbsp;: vous opposer &agrave; certains traitements</li>
    </ul>
    <p><strong>Suppression de compte&nbsp;:</strong> vous pouvez supprimer votre compte directement depuis vos <a href="/settings">Param&egrave;tres</a> (section &laquo;&nbsp;Zone dangereuse&nbsp;&raquo;). La suppression est imm&eacute;diate et irr&eacute;versible&nbsp;: profil, playlists, scores et toutes les donn&eacute;es associ&eacute;es sont effac&eacute;s.</p>
    <p>Vous pouvez aussi passer votre profil en <strong>&laquo;&nbsp;Priv&eacute;&nbsp;&raquo;</strong> depuis les <a href="/settings">Param&egrave;tres</a> pour ne plus appara&icirc;tre dans les recherches publiques, sans supprimer votre compte.</p>
    <p>Si vous estimez que vos droits ne sont pas respect&eacute;s, vous pouvez d&eacute;poser une r&eacute;clamation aupr&egrave;s de la <strong>CNIL</strong> (<a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer">cnil.fr</a>).</p>
  </section>

  <section>
    <h2>8. Conservation des donn&eacute;es</h2>
    <p>Les donn&eacute;es de compte sont conserv&eacute;es tant que le compte est actif. En cas de suppression de compte, toutes les donn&eacute;es personnelles associ&eacute;es sont effac&eacute;es imm&eacute;diatement. Les donn&eacute;es anonymis&eacute;es (statistiques agr&eacute;g&eacute;es sans identifiant) peuvent &ecirc;tre conserv&eacute;es &agrave; des fins statistiques.</p>
    <p>Journal des soir&eacute;es&nbsp;: 30 jours, ou 90 jours pour la partie d&rsquo;une soir&eacute;e o&ugrave; l&rsquo;organisateur a appel&eacute; notre assistance (de l&rsquo;heure qui pr&eacute;c&egrave;de l&rsquo;appel &agrave; la fin de la soir&eacute;e).</p>
    <p>Mesure d&rsquo;audience anonyme&nbsp;: d&eacute;tail des &eacute;v&eacute;nements 90 jours, totaux par jour 25 mois, identifiant de mesure 13 mois au plus (section 5bis).</p>
  </section>

  <section>
    <h2>9. Contact</h2>
    <p>Pour toute question relative &agrave; vos donn&eacute;es ou &agrave; la pr&eacute;sente politique&nbsp;: <a href="mailto:theo@zik-music.fr">theo@zik-music.fr</a> ou via <a href="https://github.com/Tfoucher5/ZIK/issues" target="_blank" rel="noopener noreferrer">GitHub Issues</a>.</p>
  </section>
</LegalPage>
