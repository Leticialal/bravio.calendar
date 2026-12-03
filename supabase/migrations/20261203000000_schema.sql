-- =====================================================================
-- Calendário Fiscal Bravio — schema inicial
-- =====================================================================
create extension if not exists citext;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
create type admin_role        as enum ('admin', 'editor');
create type calendar_status   as enum ('draft', 'published', 'unpublished');
create type client_status     as enum ('active', 'inactive');
create type campaign_mode     as enum ('auto_on_publish', 'scheduled', 'manual', 'test');
create type campaign_status   as enum ('draft', 'scheduled', 'processing', 'completed', 'partial', 'failed', 'cancelled');
create type delivery_status   as enum ('pending', 'sending', 'sent', 'delivered', 'bounced', 'complained', 'failed', 'skipped');

-- ---------------------------------------------------------------------
-- Usuários administrativos (ligados ao Supabase Auth)
-- ---------------------------------------------------------------------
create table admin_profiles (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null,
  role        admin_role not null default 'editor',
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Regimes tributários (extensível sem alterar código)
-- ---------------------------------------------------------------------
create table tax_regimes (
  id          smallint generated always as identity primary key,
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name        text not null,
  card_title  text not null,          -- ex.: "Empresas do Simples Nacional"
  sort_order  smallint not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Calendários (1 por regime + mês + ano)
-- ---------------------------------------------------------------------
create table calendars (
  id                  uuid primary key default gen_random_uuid(),
  regime_id           smallint not null references tax_regimes (id),
  year                smallint not null check (year between 2000 and 2100),
  month               smallint not null check (month between 1 and 12),
  title               text,
  description         text,
  status              calendar_status not null default 'draft',
  current_version_id  uuid,                         -- FK adicionada abaixo
  published_at        timestamptz,
  published_by        uuid references auth.users (id),
  created_by          uuid references auth.users (id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint calendars_unique_period unique (regime_id, year, month)
);
create index calendars_public_idx on calendars (status, year, month);

-- Versões de arquivo (histórico de substituições)
create table calendar_versions (
  id              uuid primary key default gen_random_uuid(),
  calendar_id     uuid not null references calendars (id) on delete cascade,
  version_number  integer not null,
  file_path       text not null,                 -- arquivo original no Storage
  mime_type       text not null check (mime_type in ('application/pdf', 'image/png', 'image/jpeg', 'image/webp')),
  pdf_path        text,                          -- PDF para download (gerado se o original for imagem)
  preview_path    text,                          -- imagem de prévia
  size_bytes      bigint not null check (size_bytes > 0 and size_bytes <= 20 * 1024 * 1024),
  sha256          text not null,
  note            text,
  uploaded_by     uuid references auth.users (id),
  created_at      timestamptz not null default now(),
  constraint calendar_versions_unique_number unique (calendar_id, version_number)
);

alter table calendars
  add constraint calendars_current_version_fk
  foreign key (current_version_id) references calendar_versions (id) on delete set null;

-- Obrigações informadas pela equipe (nunca geradas pelo sistema)
create table calendar_obligations (
  id           uuid primary key default gen_random_uuid(),
  calendar_id  uuid not null references calendars (id) on delete cascade,
  due_date     date not null,
  name         text not null check (length(trim(name)) > 0),
  description  text,
  sort_order   smallint not null default 0,
  created_at   timestamptz not null default now()
);
create index calendar_obligations_calendar_idx on calendar_obligations (calendar_id, due_date);

-- A data de vencimento precisa pertencer ao mês/ano do calendário
create or replace function check_obligation_in_period() returns trigger
language plpgsql as $$
declare c record;
begin
  select year, month into c from calendars where id = new.calendar_id;
  if extract(year from new.due_date) <> c.year or extract(month from new.due_date) <> c.month then
    raise exception 'A data % não pertence ao período do calendário (%/%)', new.due_date, c.month, c.year;
  end if;
  return new;
end $$;

create trigger calendar_obligations_period
  before insert or update on calendar_obligations
  for each row execute function check_obligation_in_period();

-- ---------------------------------------------------------------------
-- Clientes e grupos de envio
-- ---------------------------------------------------------------------
create table clients (
  id                 uuid primary key default gen_random_uuid(),
  contact_name       text not null,
  company_name       text not null,
  email              citext not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status             client_status not null default 'active',
  unsubscribed_at    timestamptz,
  unsubscribe_token  uuid not null unique default gen_random_uuid(),
  notes              text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table distribution_groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  regime_id   smallint not null references tax_regimes (id),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table client_group_members (
  client_id  uuid not null references clients (id) on delete cascade,
  group_id   uuid not null references distribution_groups (id) on delete cascade,
  added_at   timestamptz not null default now(),
  primary key (client_id, group_id)
);

-- ---------------------------------------------------------------------
-- Campanhas e envios
-- ---------------------------------------------------------------------
create table campaigns (
  id                    uuid primary key default gen_random_uuid(),
  name                  text not null,
  calendar_id           uuid not null references calendars (id),
  calendar_version_id   uuid references calendar_versions (id),
  group_id              uuid references distribution_groups (id),
  mode                  campaign_mode not null,
  status                campaign_status not null default 'draft',
  scheduled_for         timestamptz,
  attach_pdf            boolean not null default true,
  is_correction         boolean not null default false,  -- reenvio intencional após correção
  test_recipients       citext[],                        -- só para mode = 'test'
  idempotency_key       text not null unique,
  total_recipients      integer not null default 0,
  sent_count            integer not null default 0,
  failed_count          integer not null default 0,
  started_at            timestamptz,
  finished_at           timestamptz,
  created_by            uuid references auth.users (id),
  created_at            timestamptz not null default now(),
  constraint campaigns_schedule_required check (mode <> 'scheduled' or scheduled_for is not null),
  constraint campaigns_test_recipients check (mode <> 'test' or cardinality(test_recipients) > 0)
);
create index campaigns_due_idx on campaigns (status, scheduled_for);

create table campaign_deliveries (
  id                   uuid primary key default gen_random_uuid(),
  campaign_id          uuid not null references campaigns (id) on delete cascade,
  calendar_id          uuid not null references calendars (id),
  client_id            uuid references clients (id) on delete set null,
  email                citext not null,                 -- cópia no momento do envio
  is_test              boolean not null default false,
  is_correction        boolean not null default false,
  status               delivery_status not null default 'pending',
  attempts             smallint not null default 0,
  next_attempt_at      timestamptz not null default now(),
  last_error           text,
  provider_message_id  text unique,
  sent_at              timestamptz,
  updated_at           timestamptz not null default now(),
  constraint deliveries_unique_per_campaign unique (campaign_id, email)
);
create index campaign_deliveries_queue_idx on campaign_deliveries (status, next_attempt_at);

-- Prevenção de duplicidade entre campanhas:
-- o mesmo calendário nunca vai duas vezes ao mesmo cliente (exceto testes e correções explícitas).
create unique index deliveries_unique_calendar_client
  on campaign_deliveries (calendar_id, client_id)
  where is_test = false and is_correction = false and client_id is not null;

create table email_events (
  id                   bigint generated always as identity primary key,
  delivery_id          uuid references campaign_deliveries (id) on delete set null,
  provider_message_id  text,
  event_type           text not null,
  payload              jsonb not null,
  received_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Importação de CSV, configurações e auditoria
-- ---------------------------------------------------------------------
create table import_jobs (
  id            uuid primary key default gen_random_uuid(),
  file_name     text not null,
  total_rows    integer not null default 0,
  inserted      integer not null default 0,
  updated       integer not null default 0,
  skipped       integer not null default 0,
  errors        jsonb not null default '[]',
  created_by    uuid references auth.users (id),
  created_at    timestamptz not null default now()
);

create table settings (
  key         text primary key,
  value       jsonb not null,
  updated_by  uuid references auth.users (id),
  updated_at  timestamptz not null default now()
);

create table audit_log (
  id           bigint generated always as identity primary key,
  entity       text not null,
  entity_id    text,
  action       text not null,
  actor        uuid references auth.users (id),
  data         jsonb,
  created_at   timestamptz not null default now()
);
create index audit_log_entity_idx on audit_log (entity, entity_id, created_at desc);

-- ---------------------------------------------------------------------
-- updated_at automático
-- ---------------------------------------------------------------------
create or replace function set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

create trigger calendars_updated_at before update on calendars
  for each row execute function set_updated_at();
create trigger clients_updated_at before update on clients
  for each row execute function set_updated_at();
create trigger deliveries_updated_at before update on campaign_deliveries
  for each row execute function set_updated_at();
