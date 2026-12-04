-- Mesure d'audience anonyme (plan admin du 04/12/2026, étape « Mesure ») :
-- parcours et actions des visiteurs et moments clés des soirées. Sans IP,
-- sans empreinte, sans texte saisi, jamais relié à un compte : visitor et
-- session sont des identifiants tirés au hasard par le navigateur.
--
-- ops.events : le détail, 90 jours. ops.events_jour : totaux par jour (heure
-- de Paris), 25 mois. Pas de découpage par mois : quelques dizaines de Mo par
-- mois, un index BRIN sur at sert la purge et les totaux. À revoir au-delà de
-- quelques dizaines de millions de lignes.
--
-- Serveur seulement : pas de politique, aucun droit pour anon et
-- authenticated. Le serveur écrit par lots (ops.record_events) et calcule les
-- totaux puis purge chaque jour (ops.events_nightly), avec la clé
-- service_role ; fonctions security invoker.
--
-- Pour défaire :
--   drop function ops.events_nightly();
--   drop function ops.record_events(jsonb);
--   drop table ops.events_jour;
--   drop table ops.events;

create table if not exists ops.events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  name text not null check (name ~ '^[a-z][a-z0-9_]{1,39}$'),
  visitor uuid,
  session uuid,
  page text check (char_length(page) <= 120),
  source text check (char_length(source) <= 60),
  device text check (device in ('mobile', 'tablette', 'pc')),
  version text check (char_length(version) <= 20),
  props jsonb not null default '{}'::jsonb
    check (jsonb_typeof(props) = 'object' and octet_length(props::text) <= 1000)
);
create index if not exists events_at_brin on ops.events using brin (at);

create table if not exists ops.events_jour (
  jour date not null,
  name text not null check (name ~ '^[a-z][a-z0-9_]{1,39}$'),
  page text not null default '',
  source text not null default '',
  device text not null default '',
  total integer not null check (total >= 0),
  visiteurs integer not null check (visiteurs >= 0),
  sessions integer not null check (sessions >= 0),
  primary key (jour, name, page, source, device)
);

alter table ops.events enable row level security;
alter table ops.events_jour enable row level security;
revoke all on ops.events, ops.events_jour from public, anon, authenticated;
grant select, insert, delete on ops.events, ops.events_jour to service_role;

-- p_rows : [{ at, name, visitor, session, page, source, device, version, props }]
-- Tout est lu en texte et vérifié avant conversion : un élément qui n'est pas
-- un objet, un nom ou des props hors format écartent la ligne ; un identifiant,
-- une date ou un appareil hors format sont vidés. Le lot n'échoue pas pour une
-- ligne. Seuls un JSON illisible par Postgres (\u0000) ou une date au bon
-- motif mais impossible (mois 99) le feraient : le serveur n'envoie que des
-- valeurs vérifiées et des dates de toISOString() (services/analytics/collect.js).
create or replace function ops.record_events(p_rows jsonb)
returns void
language sql
set search_path = ''
as $$
  insert into ops.events (at, name, visitor, session, page, source, device, version, props)
  select case when r.at ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$'
              then least(r.at::timestamptz, now()) else now() end,
         r.name,
         case when r.visitor ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then r.visitor::uuid end,
         case when r.session ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then r.session::uuid end,
         left(r.page, 120),
         left(r.source, 60),
         case when r.device in ('mobile', 'tablette', 'pc') then r.device end,
         left(r.version, 20),
         coalesce(r.props, '{}'::jsonb)
  from jsonb_array_elements(
         case when jsonb_typeof(p_rows) = 'array' then p_rows else '[]'::jsonb end
       ) as x(o)
  cross join lateral jsonb_to_record(
         case when jsonb_typeof(x.o) = 'object' then x.o else '{}'::jsonb end
       ) as r(at text, name text, visitor text, session text, page text,
         source text, device text, version text, props jsonb)
  where jsonb_typeof(x.o) = 'object'
    and r.name ~ '^[a-z][a-z0-9_]{1,39}$'
    and jsonb_typeof(coalesce(r.props, '{}'::jsonb)) = 'object'
    and octet_length(coalesce(r.props, '{}'::jsonb)::text) <= 1000;
$$;

-- Totaux des deux derniers jours complets (recalculés : un lot arrivé en
-- retard est compté), puis purge. Sans effet de bord si appelée plusieurs fois.
create or replace function ops.events_nightly()
returns void
language plpgsql
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Europe/Paris')::date;
  debut timestamptz := (today - 2)::timestamp at time zone 'Europe/Paris';
  fin timestamptz := today::timestamp at time zone 'Europe/Paris';
begin
  delete from ops.events_jour where jour >= today - 2 and jour < today;
  insert into ops.events_jour (jour, name, page, source, device, total, visiteurs, sessions)
  select (e.at at time zone 'Europe/Paris')::date,
         e.name,
         coalesce(e.page, ''),
         coalesce(e.source, ''),
         coalesce(e.device, ''),
         count(*),
         count(distinct e.visitor),
         count(distinct e.session)
  from ops.events e
  where e.at >= debut and e.at < fin
  group by 1, 2, 3, 4, 5;
  delete from ops.events where at < now() - interval '90 days';
  delete from ops.events_jour where jour < (today - interval '25 months')::date;
end;
$$;

revoke execute on function ops.record_events(jsonb), ops.events_nightly()
  from public, anon, authenticated;
grant execute on function ops.record_events(jsonb), ops.events_nightly()
  to service_role;
