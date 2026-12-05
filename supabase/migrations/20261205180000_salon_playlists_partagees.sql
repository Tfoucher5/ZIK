-- Playlists qu'un hôte de soirée gratuite laisse reprendre aux joueurs
-- (réglage « Les joueurs peuvent reprendre mes playlists », coupé par défaut).
-- Vague 2, lot 4b (boucle joueur → organisateur) : l'arrivée « Après ta
-- partie » (/salon?depuis=<code>) coche celles que le nouvel organisateur
-- peut lire. Une ligne par code, tenue à jour par le serveur à chaque
-- changement du réglage ou des playlists, retirée quand l'hôte coupe le
-- partage ou que la soirée passe Pro ; ignorée et purgée après 24 h. Ni hôte
-- ni lieu : un code et des identifiants de playlists.
--
-- Serveur seulement : RLS sans politique, aucun droit pour anon et
-- authenticated, lu et écrit avec service_role.
--
-- Pour défaire : drop table salon.shared_playlists;

create table if not exists salon.shared_playlists (
  salon_code text primary key check (salon_code ~ '^[A-Z0-9]{4,8}$'),
  playlist_ids uuid[] not null
    check (cardinality(playlist_ids) between 1 and 50),
  updated_at timestamptz not null default now()
);
create index if not exists shared_playlists_updated
  on salon.shared_playlists (updated_at);

alter table salon.shared_playlists enable row level security;
revoke all on salon.shared_playlists from public, anon, authenticated;
grant select, insert, update, delete on salon.shared_playlists to service_role;
