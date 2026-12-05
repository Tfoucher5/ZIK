-- Playlists d'une soirée ZIK Soirée que l'hôte accepte de partager (réglage
-- « Les joueurs peuvent reprendre mes playlists », coupé par défaut). Vague 2,
-- lot 4b (boucle joueur → organisateur) : l'arrivée « Après ta partie »
-- (/salon?depuis=<code>) coche ces playlists, seulement celles que le
-- nouvel organisateur peut lire (publiques). Nul quand l'hôte ne partage pas,
-- pour le jeu en ligne et les parties d'avant cette migration. Écrit et lu
-- par le serveur (service_role) ; des identifiants de playlists, rien d'autre.
-- Droits : ceux de la table (lecture pour anon et authenticated, écriture
-- par le serveur).
-- Pour défaire : alter table play.games drop column shared_playlist_ids;
alter table play.games
  add column if not exists shared_playlist_ids uuid[]
  check (cardinality(shared_playlist_ids) <= 50);
