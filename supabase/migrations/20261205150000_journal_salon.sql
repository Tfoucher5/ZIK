-- Journal des soirées et dossiers d'appel (vague 2, lot 1, maquette moteur
-- validée par Théo le 05/12/2026).
--
-- salon.events : ce qui se passe dans un salon (écrans qui arrivent ou
-- partent, manches, pauses, pannes, chat d'aide), écrit par lots par le
-- serveur. Jamais de lien de média ni de réponse tapée par un joueur.
-- 30 jours.
-- salon.calls : un dossier par « Appeler un admin ». Le journal du salon de
-- 60 min avant l'appel jusqu'à la fermeture du salon est gardé 90 jours avec
-- le dossier, pour enquêter quand personne n'a répondu pendant la soirée.
--
-- Serveur seulement : RLS sans politique, aucun droit pour anon et
-- authenticated, fonctions security invoker appelées avec service_role.
--
-- Pour défaire :
--   drop function salon.journal_nightly();
--   drop function salon.record_journal(jsonb);
--   drop table salon.calls;
--   drop table salon.events;

create table if not exists salon.events (
  id bigint generated always as identity primary key,
  salon_id uuid not null,
  salon_code text not null check (salon_code ~ '^[A-Z0-9]{4,8}$'),
  seq integer not null check (seq > 0),
  at timestamptz not null default now(),
  type text not null check (type ~ '^[a-z][a-z0-9_]{1,39}$'),
  text text check (char_length(text) <= 600),
  data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 2000)
);
create index if not exists events_salon_seq on salon.events (salon_id, seq);
create index if not exists events_at_brin on salon.events using brin (at);

create table if not exists salon.calls (
  id uuid primary key,
  salon_id uuid not null,
  salon_code text not null check (salon_code ~ '^[A-Z0-9]{4,8}$'),
  host_user_id uuid references auth.users (id) on delete set null,
  pro boolean not null default false,
  message text check (char_length(message) <= 600),
  requested_at timestamptz not null default now(),
  answered_at timestamptz,
  salon_closed_at timestamptz,
  status text not null default 'a_traiter'
    check (status in ('a_traiter', 'classe')),
  draft text check (char_length(draft) <= 4000),
  handled_at timestamptz
);
create index if not exists calls_salon on salon.calls (salon_id);
create index if not exists calls_requested on salon.calls (requested_at desc);
create index if not exists calls_host on salon.calls (host_user_id);

alter table salon.events enable row level security;
alter table salon.calls enable row level security;
revoke all on salon.events, salon.calls from public, anon, authenticated;
grant select, insert, delete on salon.events to service_role;
grant select, insert, update, delete on salon.calls to service_role;

-- p_rows : [{ salon_id, salon_code, seq, at, type, text, data }]
-- Une ligne au format faux (identifiant, code, type, données) est écartée.
-- Un seq non entier ou une date au bon motif mais impossible feraient
-- échouer le lot : le serveur n'envoie que des entiers et des dates de
-- toISOString() (services/journal/buffer.js).
create or replace function salon.record_journal(p_rows jsonb)
returns void
language sql
set search_path = ''
as $$
  insert into salon.events (salon_id, salon_code, seq, at, type, text, data)
  select r.salon_id::uuid,
         r.salon_code,
         r.seq,
         case when r.at ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$'
              then least(r.at::timestamptz, now()) else now() end,
         r.type,
         left(r.text, 600),
         coalesce(r.data, '{}'::jsonb)
  from jsonb_array_elements(
         case when jsonb_typeof(p_rows) = 'array' then p_rows else '[]'::jsonb end
       ) as x(o)
  cross join lateral jsonb_to_record(
         case when jsonb_typeof(x.o) = 'object' then x.o else '{}'::jsonb end
       ) as r(salon_id text, salon_code text, seq integer, at text, type text,
         text text, data jsonb)
  where jsonb_typeof(x.o) = 'object'
    and r.salon_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and r.salon_code ~ '^[A-Z0-9]{4,8}$'
    and r.seq > 0
    and r.type ~ '^[a-z][a-z0-9_]{1,39}$'
    and jsonb_typeof(coalesce(r.data, '{}'::jsonb)) = 'object'
    and octet_length(coalesce(r.data, '{}'::jsonb)::text) <= 2000;
$$;

-- Purge quotidienne : journal ordinaire 30 jours, dossiers 90 jours avec le
-- journal de leur fenêtre (60 min avant l'appel, jusqu'à la fermeture du
-- salon, 12 h au plus si la fermeture n'a pas été notée).
create or replace function salon.journal_nightly()
returns void
language sql
set search_path = ''
as $$
  delete from salon.calls where requested_at < now() - interval '90 days';
  delete from salon.events e
  where e.at < now() - interval '30 days'
    and not exists (
      select 1 from salon.calls c
      where c.salon_id = e.salon_id
        and e.at >= c.requested_at - interval '60 minutes'
        and e.at <= coalesce(c.salon_closed_at, c.requested_at + interval '12 hours')
    );
$$;

revoke execute on function salon.record_journal(jsonb) from public, anon, authenticated;
revoke execute on function salon.journal_nightly() from public, anon, authenticated;
grant execute on function salon.record_journal(jsonb) to service_role;
grant execute on function salon.journal_nightly() to service_role;
