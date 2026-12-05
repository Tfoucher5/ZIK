-- Admin › Catalogue (vague 2, lot 5b, maquette admin validée le 05/12) : la
-- liste des titres avec leur santé (son, pochette, année, taux trouvé en
-- soirée) et les filtres « À réparer », « Pas de son », « Vidéo seule »,
-- « Signalés », « Sans pochette », « Sans année », « Peu trouvés ». Les
-- jointures (cartes, statistiques, signalements) se font en base, une page à
-- la fois, au lieu de listes d'identifiants côté serveur. Le son suit ce que
-- le salon trouve : extrait Deezer (preview_url ou deezer_id), sinon vidéo
-- épinglée ou mémorisée (youtube_id, video_cache_id), sinon rien.
--
-- Serveur seulement : security invoker, exécutées par service_role ;
-- aucun droit pour anon et authenticated.
--
-- Pour défaire :
--   drop function catalog.admin_track_page(text, text, text, int, int);
--   drop function catalog.admin_track_counts();
--   drop function catalog.admin_track_health();

create or replace function catalog.admin_track_health()
returns table (
  id uuid, artist text, title text, cover_url text, preview_url text,
  deezer_id text, youtube_id text, video_cache_id text, source text,
  created_at timestamptz,
  year smallint, rounds_played int, players_exposed int, found_full int,
  open_issues int
)
language sql stable security invoker set search_path = ''
as $$
  select t.id, t.artist, t.title, t.cover_url, t.preview_url, t.deezer_id,
    t.youtube_id, t.video_cache_id, t.source, t.created_at, c.year, s.rounds_played,
    s.players_exposed, s.found_full, coalesce(i.n, 0)::int
  from catalog.tracks t
  left join cards.cards c on c.id = t.card_id
  left join catalog.track_stats s on s.track_id = t.id
  left join (
    select track_id, sum(count) as n
    from catalog.track_issues where status = 'open' group by track_id
  ) i on i.track_id = t.id
$$;

create or replace function catalog.admin_track_page(
  p_filter text, p_q text, p_sort text, p_limit int, p_offset int
)
returns table (
  id uuid, artist text, title text, cover_url text, preview_url text,
  deezer_id text, youtube_id text, video_cache_id text, source text,
  created_at timestamptz,
  year smallint, rounds_played int, players_exposed int, found_full int,
  open_issues int, playlist_count int, total bigint
)
language sql stable security invoker set search_path = ''
as $$
  with h as (
    select * from catalog.admin_track_health() h
    where (coalesce(p_q, '') = ''
      or h.artist ilike '%' || p_q || '%'
      or h.title ilike '%' || p_q || '%'
      or h.year::text = p_q)
    and case p_filter
      when 'repair' then h.open_issues > 0 or (h.preview_url is null
        and h.deezer_id is null and h.youtube_id is null and h.video_cache_id is null)
      when 'nosound' then h.preview_url is null and h.deezer_id is null
        and h.youtube_id is null and h.video_cache_id is null
      when 'videoonly' then h.preview_url is null and h.deezer_id is null
        and (h.youtube_id is not null or h.video_cache_id is not null)
      when 'reported' then h.open_issues > 0
      when 'nocover' then h.cover_url is null
      when 'noyear' then h.year is null
      when 'lowfound' then h.players_exposed >= 10
        and h.found_full < h.players_exposed * 0.4
      else true
    end
  )
  select h.*,
    (select count(*) from catalog.custom_playlist_tracks p
      where p.track_id = h.id)::int,
    count(*) over ()
  from h
  order by
    case when p_sort = 'played' then h.rounds_played end desc nulls last,
    case when p_sort = 'artist' then h.artist end,
    case when p_sort = 'title' then h.title end,
    h.created_at desc, h.id
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
$$;

create or replace function catalog.admin_track_counts()
returns table (
  total bigint, repair bigint, nosound bigint, videoonly bigint,
  reported bigint, nocover bigint, noyear bigint, lowfound bigint
)
language sql stable security invoker set search_path = ''
as $$
  select count(*),
    count(*) filter (where open_issues > 0 or (preview_url is null
      and deezer_id is null and youtube_id is null and video_cache_id is null)),
    count(*) filter (where preview_url is null and deezer_id is null
      and youtube_id is null and video_cache_id is null),
    count(*) filter (where preview_url is null and deezer_id is null
      and (youtube_id is not null or video_cache_id is not null)),
    count(*) filter (where open_issues > 0),
    count(*) filter (where cover_url is null),
    count(*) filter (where year is null),
    count(*) filter (where players_exposed >= 10
      and found_full < players_exposed * 0.4)
  from catalog.admin_track_health()
$$;

revoke all on function catalog.admin_track_health() from public, anon, authenticated;
revoke all on function catalog.admin_track_page(text, text, text, int, int) from public, anon, authenticated;
revoke all on function catalog.admin_track_counts() from public, anon, authenticated;
grant execute on function catalog.admin_track_health() to service_role;
grant execute on function catalog.admin_track_page(text, text, text, int, int) to service_role;
grant execute on function catalog.admin_track_counts() to service_role;
