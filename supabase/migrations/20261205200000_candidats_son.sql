-- Bac du disquaire (vague 2, lot 5c, maquette admin validée le 05/12) : les
-- candidats du son de chaque titre à réparer, préparés la nuit par le serveur
-- avec Deezer seul (décision de Théo du 05/12), hors soirée. Le jour, le
-- poste « Choisir le son » les a sous la main sans recherche.
--
-- catalog.sound_candidates : jusqu'à 6 extraits Deezer par titre, avec un
-- score de confiance (0 à 100) et ses raisons en mots. Le lien de l'extrait
-- n'est pas gardé (signé, il expire en quelques minutes) : le poste le
-- redemande à Deezer par son identifiant au moment d'écouter.
-- catalog.tracks.sound_prepared_at : dernière préparation (même sans
-- résultat), pour ne pas rechercher le même titre chaque nuit.
--
-- Serveur seulement : RLS sans politique, aucun droit pour anon et
-- authenticated, lu et écrit avec service_role.
--
-- catalog.sound_prep_queue(n) : les prochains titres à préparer (signalés,
-- puis sans son, puis vidéo seule), pas revus depuis 30 jours.
--
-- Pour défaire :
--   drop function catalog.sound_prep_queue(int);
--   drop table catalog.sound_candidates;
--   alter table catalog.tracks drop column sound_prepared_at;

alter table catalog.tracks
  add column if not exists sound_prepared_at timestamptz;

create table if not exists catalog.sound_candidates (
  track_id uuid not null references catalog.tracks (id) on delete cascade,
  deezer_id text not null check (deezer_id ~ '^[0-9]{1,20}$'),
  artist text not null,
  title text not null,
  version text,
  duration int,
  has_preview boolean not null default false,
  cover_url text,
  score smallint not null check (score between 0 and 100),
  reasons text[] not null default '{}',
  rank smallint not null,
  prepared_at timestamptz not null default now(),
  primary key (track_id, deezer_id)
);

alter table catalog.sound_candidates enable row level security;
revoke all on catalog.sound_candidates from public, anon, authenticated;
grant select, insert, update, delete on catalog.sound_candidates to service_role;

create or replace function catalog.sound_prep_queue(p_limit int)
returns table (id uuid, artist text, title text)
language sql stable security invoker set search_path = ''
as $$
  select h.id, h.artist, h.title
  from catalog.admin_track_health() h
  join catalog.tracks t on t.id = h.id
  where (h.open_issues > 0 or (h.preview_url is null and h.deezer_id is null))
    and (t.sound_prepared_at is null
      or t.sound_prepared_at < now() - interval '30 days')
  order by h.open_issues > 0 desc,
    (h.youtube_id is null and h.video_cache_id is null) desc,
    t.sound_prepared_at nulls first, h.id
  limit least(greatest(p_limit, 1), 200)
$$;

revoke all on function catalog.sound_prep_queue(int) from public, anon, authenticated;
grant execute on function catalog.sound_prep_queue(int) to service_role;
