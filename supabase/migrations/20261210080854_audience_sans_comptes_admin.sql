-- Plan (06/12, demande de Théo, suite de #696) : les comptes admin (profiles.role =
-- 'super_admin') ne comptent plus dans l'audience, la répartition et les cohortes de
-- Chiffres. La vue d'activité les écarte, les cohortes aussi à l'inscription.
-- Pour défaire : recréer la vue et la fonction depuis 20261111210000_fonctions_domaine.sql.

create or replace view ops.admin_user_activity with (security_invoker = true) as
  select a.user_id, a.day, a.activity
    from (
      select gp.user_id,
             (g.started_at at time zone 'Europe/Paris')::date as day,
             'blindtest'::text as activity
        from play.game_players gp
        join play.games g on g.id = gp.game_id
       where gp.user_id is not null
      union all
      select dr.user_id, dr.date as day, 'zikle'::text as activity
        from play.daily_results dr
       where dr.user_id is not null
      union all
      select wc.user_id,
             (wc.updated_at at time zone 'Europe/Paris')::date as day,
             'defi'::text as activity
        from play.weekly_challenge_contributions wc
       where wc.user_id is not null
    ) a
   where a.user_id not in (
     select id from public.profiles where role = 'super_admin'
   );

revoke all on ops.admin_user_activity from public, anon, authenticated;
grant select on ops.admin_user_activity to service_role;

create or replace function ops.admin_retention_cohorts(p_activity text, p_weeks integer)
returns table(cohort_week date, cohort_size integer, w1 integer, w2 integer, w3 integer, w4 integer)
language sql
set search_path = ''
as $$
  with cohorts as (
    select p.id,
           (date_trunc('week', p.created_at at time zone 'Europe/Paris'))::date as wk
      from public.profiles p
     where (p.created_at at time zone 'Europe/Paris')::date
           >= (date_trunc('week', now() at time zone 'Europe/Paris'))::date - (p_weeks * 7)
       and p.role is distinct from 'super_admin'
  ),
  acts as (
    select a.user_id, (date_trunc('week', a.day::timestamp))::date as wk
      from ops.admin_user_activity a
     where a.activity = p_activity
     group by 1, 2
  )
  select c.wk,
         count(distinct c.id)::int,
         count(distinct c.id) filter (where a.wk = c.wk + 7)::int,
         count(distinct c.id) filter (where a.wk = c.wk + 14)::int,
         count(distinct c.id) filter (where a.wk = c.wk + 21)::int,
         count(distinct c.id) filter (where a.wk = c.wk + 28)::int
    from cohorts c
    left join acts a on a.user_id = c.id
   group by c.wk
   order by c.wk;
$$;

revoke execute on function ops.admin_retention_cohorts(text, integer)
from public, anon, authenticated;

grant execute on function ops.admin_retention_cohorts(text, integer)
to service_role;
