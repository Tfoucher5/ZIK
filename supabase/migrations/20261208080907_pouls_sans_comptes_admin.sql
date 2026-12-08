-- Plan (06/12, demande de Théo, suite de #680) : les comptes admin (profiles.role =
-- 'super_admin') ne comptent plus dans le pouls de Chiffres : inscriptions, nouveaux
-- joueurs et soirées qu'ils animent. Les visites restent anonymes, donc comptées.
-- Pour défaire : recréer ops.admin_pulse depuis 20261207080838_pouls_sans_etoile_polaire.sql.

create or replace function ops.admin_pulse(p_days integer default 30)
returns table(activation_cohort bigint, activation_played bigint, return_cohort bigint, return_back bigint, salon_guests bigint, salon_invite_hosts bigint, visits bigint, visits_social bigint)
language sql
set search_path = ''
as $$
  with staff as (
    select id from public.profiles where role = 'super_admin'
  ),
  signups as (
    select id from public.profiles
    where created_at >= now() - make_interval(days => p_days)
      and id not in (select id from staff)
  ),
  first_play as (
    select gp.user_id, min(g.started_at) as first_at
    from play.game_players gp
    join play.games g on g.id = gp.game_id
    where gp.user_id is not null
      and gp.user_id not in (select id from staff)
    group by gp.user_id
  ),
  newcomers as (
    select user_id, first_at from first_play
    where first_at >= now() - make_interval(days => p_days + 7)
      and first_at < now() - interval '7 days'
  ),
  salons as (
    select player_count, origin from play.games
    where source = 'salon'
      and started_at >= now() - make_interval(days => p_days)
      and (host_id is null or host_id not in (select id from staff))
  ),
  visits as (
    select medium from ops.visit_sources
    where created_at >= now() - make_interval(days => p_days)
  )
  select
    (select count(*) from signups),
    (select count(*) from signups s
      where exists (select 1 from play.game_players gp where gp.user_id = s.id)
         or exists (select 1 from play.daily_results dr where dr.user_id = s.id)),
    (select count(*) from newcomers),
    (select count(*) from newcomers n
      where exists (
        select 1 from play.game_players gp
        join play.games g on g.id = gp.game_id
        where gp.user_id = n.user_id
          and g.started_at >= date_trunc('day', n.first_at) + interval '1 day'
          and g.started_at < date_trunc('day', n.first_at) + interval '8 days'
      )),
    (select coalesce(sum(greatest(player_count - 1, 0)), 0) from salons),
    (select count(*) from salons where origin = 'invite'),
    (select count(*) from visits),
    (select count(*) from visits where medium = 'social');
$$;

revoke execute on function ops.admin_pulse(integer) from public, anon, authenticated;
grant execute on function ops.admin_pulse(integer) to service_role;
