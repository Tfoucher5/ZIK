-- Plan (06/12, demande de Théo, suite de #688) : les comptes admin (profiles.role =
-- 'super_admin') ne comptent plus dans les 4 courbes « Les 7 derniers jours » de
-- Chiffres : inscriptions, joueurs actifs, parties qu'ils animent, Zikle joués.
-- Les invités sans compte restent comptés, sauf dans les soirées animées par un admin.
-- Pour défaire : recréer les 4 fonctions depuis 20261111210000_fonctions_domaine.sql.

create or replace function ops.admin_signups_per_day(p_days integer)
returns table(day date, n integer)
language sql
set search_path = ''
as $$
  select d.day::date, count(p.id)::int
  from generate_series(
    (now() at time zone 'Europe/Paris')::date - (p_days - 1),
    (now() at time zone 'Europe/Paris')::date,
    interval '1 day'
  ) as d(day)
  left join public.profiles p
    on (p.created_at at time zone 'Europe/Paris')::date = d.day::date
   and p.role is distinct from 'super_admin'
  group by d.day order by d.day;
$$;

create or replace function ops.admin_active_players_per_day(p_days integer)
returns table(day date, n integer)
language sql
set search_path = ''
as $$
  select d.day::date, count(distinct coalesce(gp.user_id::text, gp.username))::int
  from generate_series(
    (now() at time zone 'Europe/Paris')::date - (p_days - 1),
    (now() at time zone 'Europe/Paris')::date,
    interval '1 day'
  ) as d(day)
  left join play.games g
    on (g.started_at at time zone 'Europe/Paris')::date = d.day::date
   and (g.host_id is null or g.host_id not in (
     select id from public.profiles where role = 'super_admin'
   ))
  left join play.game_players gp
    on gp.game_id = g.id
   and (gp.user_id is null or gp.user_id not in (
     select id from public.profiles where role = 'super_admin'
   ))
  group by d.day order by d.day;
$$;

create or replace function ops.admin_games_per_day(p_days integer)
returns table(day date, n integer)
language sql
set search_path = ''
as $$
  select d.day::date, count(g.id)::int
  from generate_series(
    (now() at time zone 'Europe/Paris')::date - (p_days - 1),
    (now() at time zone 'Europe/Paris')::date,
    interval '1 day'
  ) as d(day)
  left join play.games g
    on (g.started_at at time zone 'Europe/Paris')::date = d.day::date
   and (g.host_id is null or g.host_id not in (
     select id from public.profiles where role = 'super_admin'
   ))
  group by d.day order by d.day;
$$;

create or replace function ops.admin_zikle_per_day(p_days integer)
returns table(day date, n integer)
language sql
set search_path = ''
as $$
  select d.day::date, count(dr.id)::int
  from generate_series(
    (now() at time zone 'Europe/Paris')::date - (p_days - 1),
    (now() at time zone 'Europe/Paris')::date,
    interval '1 day'
  ) as d(day)
  left join play.daily_results dr
    on dr.date = d.day::date
   and dr.user_id not in (
     select id from public.profiles where role = 'super_admin'
   )
  group by d.day order by d.day;
$$;

revoke execute on function
  ops.admin_signups_per_day(integer),
  ops.admin_active_players_per_day(integer),
  ops.admin_games_per_day(integer),
  ops.admin_zikle_per_day(integer)
from public, anon, authenticated;

grant execute on function
  ops.admin_signups_per_day(integer),
  ops.admin_active_players_per_day(integer),
  ops.admin_games_per_day(integer),
  ops.admin_zikle_per_day(integer)
to service_role;
