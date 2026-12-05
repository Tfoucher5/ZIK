-- Poste « Choisir le son » (vague 2, lot 5c-2, maquette admin validée le
-- 05/12) : les files du poste (Signalés, Pas de son, Sûrs à confirmer) avec
-- les candidats préparés la nuit, lues en une requête.
--
-- catalog.tracks.sound_skipped_at : titre ignoré dans le poste ; il revient
-- après sa prochaine préparation (30 jours).
-- catalog.sound_prep_queue : ne compte plus que les signalements du son
-- (vidéo, audio), pas ceux des infos du titre.
-- catalog.sound_desk(file, n) et sound_desk_counts() : serveur seulement.
--
-- Pour défaire :
--   drop function catalog.sound_desk(text, int);
--   drop function catalog.sound_desk_counts();
--   alter table catalog.tracks drop column sound_skipped_at;
--   puis recréer sound_prep_queue depuis 20261205200000_candidats_son.sql

alter table catalog.tracks
  add column if not exists sound_skipped_at timestamptz;

create or replace function catalog.sound_prep_queue(p_limit int)
returns table (id uuid, artist text, title text)
language sql stable security invoker set search_path = ''
as $$
  select t.id, t.artist, t.title
  from catalog.tracks t
  left join (
    select track_id, sum(count) as n from catalog.track_issues
    where status = 'open' and kind in ('video', 'audio') group by track_id
  ) i on i.track_id = t.id
  where (i.n > 0 or (t.preview_url is null and t.deezer_id is null))
    and (t.sound_prepared_at is null
      or t.sound_prepared_at < now() - interval '30 days')
  order by i.n is not null desc,
    (t.youtube_id is null and t.video_cache_id is null) desc,
    t.sound_prepared_at nulls first, t.id
  limit least(greatest(p_limit, 1), 200)
$$;

create or replace function catalog.sound_desk(p_file text, p_limit int)
returns table (
  id uuid, artist text, title text, cover_url text, youtube_id text,
  video_cache_id text, deezer_id text, prepared_at timestamptz,
  issues jsonb, candidates jsonb
)
language sql stable security invoker set search_path = ''
as $$
  with base as (
    select t.*,
      coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind,
          'count', i.count, 'note', i.note) order by i.count desc)
        from catalog.track_issues i
        where i.track_id = t.id and i.status = 'open'
          and i.kind in ('video', 'audio')), '[]'::jsonb) as issues,
      coalesce((select jsonb_agg(to_jsonb(c) - 'track_id' - 'prepared_at'
          order by c.rank)
        from catalog.sound_candidates c where c.track_id = t.id),
        '[]'::jsonb) as candidates
    from catalog.tracks t
    where t.sound_prepared_at is not null
      and (t.sound_skipped_at is null
        or t.sound_skipped_at < t.sound_prepared_at)
  ), todo as (
    select b.*, jsonb_array_length(b.issues) > 0 as reported,
      b.preview_url is null and b.deezer_id is null as nosound,
      coalesce((b.candidates -> 0 ->> 'score')::int, 0) >= 90 as sure
    from base b
  )
  select id, artist, title, cover_url, youtube_id, video_cache_id, deezer_id,
    sound_prepared_at, issues, candidates
  from todo
  where (reported or nosound) and case p_file
    when 'reported' then reported
    when 'nosound' then nosound
    when 'sure' then sure
    else false end
  order by jsonb_array_length(candidates) > 0 desc,
    coalesce((issues -> 0 ->> 'count')::int, 0) desc,
    (candidates -> 0 ->> 'score')::int desc nulls last, id
  limit least(greatest(p_limit, 1), 100)
$$;

create or replace function catalog.sound_desk_counts()
returns table (reported bigint, nosound bigint, sure bigint)
language sql stable security invoker set search_path = ''
as $$
  with t as (
    select exists (select 1 from catalog.track_issues i
        where i.track_id = t.id and i.status = 'open'
          and i.kind in ('video', 'audio')) as reported,
      t.preview_url is null and t.deezer_id is null as nosound,
      coalesce((select max(c.score) from catalog.sound_candidates c
        where c.track_id = t.id), 0) >= 90 as sure
    from catalog.tracks t
    where t.sound_prepared_at is not null
      and (t.sound_skipped_at is null
        or t.sound_skipped_at < t.sound_prepared_at)
  )
  select count(*) filter (where reported),
    count(*) filter (where nosound),
    count(*) filter (where sure and (reported or nosound))
  from t
$$;

revoke all on function catalog.sound_desk(text, int) from public, anon, authenticated;
revoke all on function catalog.sound_desk_counts() from public, anon, authenticated;
grant execute on function catalog.sound_desk(text, int) to service_role;
grant execute on function catalog.sound_desk_counts() to service_role;
