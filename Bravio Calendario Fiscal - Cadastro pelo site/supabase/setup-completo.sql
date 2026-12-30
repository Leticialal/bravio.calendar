-- ================================================================
-- Calendário Fiscal Bravio — instalação completa do banco
-- Cole tudo no SQL Editor do Supabase e clique em Run (uma vez só).
-- ================================================================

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

-- =====================================================================
-- Row Level Security e Storage
-- Regra geral: o público (anon) só lê calendários PUBLICADOS.
-- Escrita sempre por usuários do painel (admin_profiles ativos).
-- Rotinas de envio usam a service role (ignora RLS) apenas no servidor.
-- =====================================================================

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from admin_profiles where user_id = auth.uid() and active
  );
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from admin_profiles where user_id = auth.uid() and active and role = 'admin'
  );
$$;

alter table admin_profiles        enable row level security;
alter table tax_regimes           enable row level security;
alter table calendars             enable row level security;
alter table calendar_versions     enable row level security;
alter table calendar_obligations  enable row level security;
alter table clients               enable row level security;
alter table distribution_groups   enable row level security;
alter table client_group_members  enable row level security;
alter table campaigns             enable row level security;
alter table campaign_deliveries   enable row level security;
alter table email_events          enable row level security;
alter table import_jobs           enable row level security;
alter table settings              enable row level security;
alter table audit_log             enable row level security;

-- ---- Leitura pública -------------------------------------------------
create policy "regimes ativos são públicos" on tax_regimes
  for select using (active or is_staff());

create policy "calendários publicados são públicos" on calendars
  for select using (status = 'published' or is_staff());

create policy "versão atual de calendário publicado é pública" on calendar_versions
  for select using (
    is_staff() or exists (
      select 1 from calendars c
      where c.id = calendar_versions.calendar_id
        and c.status = 'published'
        and c.current_version_id = calendar_versions.id
    )
  );

create policy "obrigações de calendário publicado são públicas" on calendar_obligations
  for select using (
    is_staff() or exists (
      select 1 from calendars c
      where c.id = calendar_obligations.calendar_id and c.status = 'published'
    )
  );

-- ---- Escrita da equipe ----------------------------------------------
create policy "equipe gerencia regimes" on tax_regimes
  for all using (is_admin()) with check (is_admin());
create policy "equipe gerencia calendários" on calendars
  for all using (is_staff()) with check (is_staff());
create policy "equipe gerencia versões" on calendar_versions
  for all using (is_staff()) with check (is_staff());
create policy "equipe gerencia obrigações" on calendar_obligations
  for all using (is_staff()) with check (is_staff());
create policy "equipe gerencia clientes" on clients
  for all using (is_staff()) with check (is_staff());
create policy "equipe gerencia grupos" on distribution_groups
  for all using (is_staff()) with check (is_staff());
create policy "equipe gerencia membros" on client_group_members
  for all using (is_staff()) with check (is_staff());
create policy "equipe gerencia campanhas" on campaigns
  for all using (is_staff()) with check (is_staff());
create policy "equipe lê envios" on campaign_deliveries
  for select using (is_staff());
create policy "equipe lê eventos" on email_events
  for select using (is_staff());
create policy "equipe gerencia importações" on import_jobs
  for all using (is_staff()) with check (is_staff());
create policy "equipe lê configurações" on settings
  for select using (is_staff());
create policy "admin altera configurações" on settings
  for all using (is_admin()) with check (is_admin());
create policy "equipe lê auditoria" on audit_log
  for select using (is_staff());
create policy "cada um vê seu perfil" on admin_profiles
  for select using (user_id = auth.uid() or is_admin());
create policy "admin gerencia usuários" on admin_profiles
  for all using (is_admin()) with check (is_admin());

-- ---- Storage: bucket privado ----------------------------------------
-- Downloads públicos passam por rota do servidor que confere a publicação
-- e gera URL assinada de curta duração.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'calendars', 'calendars', false, 20971520,
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do nothing;

create policy "equipe lê arquivos" on storage.objects
  for select using (bucket_id = 'calendars' and is_staff());
create policy "equipe envia arquivos" on storage.objects
  for insert with check (bucket_id = 'calendars' and is_staff());
create policy "equipe atualiza arquivos" on storage.objects
  for update using (bucket_id = 'calendars' and is_staff());
-- Sem policy de delete: versões antigas são preservadas.

-- Dados iniciais (não contém datas de vencimento: elas são cadastradas pela equipe)
insert into tax_regimes (slug, name, card_title, sort_order) values
  ('simples-nacional', 'Simples Nacional', 'Empresas do Simples Nacional', 1),
  ('lucro-real-presumido', 'Lucro Real e Presumido', 'Empresas do Lucro Real e Presumido', 2)
on conflict (slug) do nothing;

insert into distribution_groups (name, regime_id)
select 'Clientes do ' || name, id from tax_regimes
on conflict (name) do nothing;

insert into settings (key, value) values
  ('company', '{"name": "Bravio", "site": null}'),
  ('email', '{"from_name": "Bravio", "from_address": null, "reply_to": null}'),
  ('automation', '{"default_mode": "scheduled", "default_day": 1, "default_time": "09:00", "timezone": "America/Sao_Paulo", "attach_pdf": true}')
on conflict (key) do nothing;

-- Calendário oficial de Dezembro/2026 — Simples Nacional (transcrição da peça enviada pela Bravio)
with c as (
  insert into calendars (regime_id, year, month, status, published_at)
  select id, 2026, 12, 'published', now() from tax_regimes where slug = 'simples-nacional'
  on conflict (regime_id, year, month) do nothing
  returning id
)
insert into calendar_obligations (calendar_id, due_date, name, sort_order)
select c.id, v.d::date, v.n, v.o
from c, (values
  ('2026-12-09', 'ICMS ST Entrada', 1),
  ('2026-12-15', 'ICMS Fronteira', 2),
  ('2026-12-18', 'INSS e FGTS', 3),
  ('2026-12-21', 'Simples Nacional', 4),
  ('2026-12-31', 'Parcelamentos Federais', 5)
) as v(d, n, o);

-- Projetos novos do Supabase não concedem acesso automático às tabelas da API.
-- Os GRANTs abrem a porta; as políticas RLS continuam decidindo QUAIS linhas cada um vê.

-- Público (site): só leitura das tabelas da área do cliente.
grant usage on schema public to anon, authenticated, service_role;
grant select on tax_regimes, calendars, calendar_versions, calendar_obligations to anon;

-- Equipe logada (painel): RLS restringe a usuários de admin_profiles.
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Rotinas do servidor (envio de e-mails, downloads).
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;

-- Etapa 2 — painel da equipe
-- Nome original do arquivo enviado (exibido no histórico)
alter table calendar_versions add column if not exists original_name text;

-- Substitui os vencimentos de um calendário numa única transação
-- (se uma data estiver errada, nada é apagado). Roda com as permissões de quem chama (RLS vale).
create or replace function replace_obligations(p_calendar_id uuid, p_items jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from calendar_obligations where calendar_id = p_calendar_id;
  insert into calendar_obligations (calendar_id, due_date, name, sort_order)
  select p_calendar_id, (i->>'dueDate')::date, trim(i->>'name'), (row_number() over ())::smallint
  from jsonb_array_elements(p_items) as i;
end $$;

grant execute on function replace_obligations(uuid, jsonb) to authenticated;

-- A equipe registra as próprias ações na auditoria (só como ela mesma)
create policy "equipe registra auditoria" on audit_log
  for insert to authenticated
  with check (is_staff() and actor = auth.uid());

-- Versão JPG comprimida do calendário (para "Baixar JPG", prévias e e-mails)
alter table calendar_versions add column if not exists image_path text;

-- Etapa 3 — clientes
alter table clients add column if not exists whatsapp text check (whatsapp is null or whatsapp ~ '^\d{12,13}$');
alter table clients alter column company_name drop not null;

create index if not exists clients_status_idx on clients (status);
create index if not exists client_group_members_group_idx on client_group_members (group_id);

-- Garante a permissão para colunas/tabelas novas
grant select, insert, update, delete on clients, client_group_members, import_jobs to authenticated;

-- =====================================================================
-- Etapa 4 — automação de envio
-- Fila de envios com proteção contra duplicidade, novas tentativas e
-- um agendador (pg_cron) que funciona mesmo sem ninguém no site.
-- =====================================================================

-- Segurança: nada envia por padrão até a equipe escolher o modo de envio
update settings
set value = value || '{"default_mode": "manual"}'::jsonb
where key = 'automation';

-- ---------------------------------------------------------------------
-- Segredo do agendador: gerado aqui dentro, ninguém precisa copiar/colar
-- ---------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.app_secrets (
  key   text primary key,
  value text not null
);
alter table private.app_secrets enable row level security;
insert into private.app_secrets (key, value)
values ('cron', encode(sha256((gen_random_uuid()::text || clock_timestamp()::text || random()::text)::bytea), 'hex'))
on conflict (key) do nothing;

-- O servidor confere o token recebido sem nunca ler o segredo
create or replace function cron_token_valid(p_token text) returns boolean
language sql stable security definer set search_path = public, private as $$
  select exists (select 1 from private.app_secrets where key = 'cron' and value = p_token);
$$;
revoke all on function cron_token_valid(text) from public, anon, authenticated;
grant execute on function cron_token_valid(text) to service_role;

-- ---------------------------------------------------------------------
-- Fila
-- ---------------------------------------------------------------------

-- Campanhas agendadas cujo horário chegou → "processando" (atômico: duas execuções não pegam a mesma)
create or replace function claim_due_campaigns() returns setof campaigns
language sql security definer set search_path = public as $$
  update campaigns
     set status = 'processing'
   where status = 'scheduled' and scheduled_for <= now()
  returning *;
$$;

-- Gera os destinatários de uma campanha. Ignora inativos, descadastrados e quem já recebeu este calendário.
create or replace function materialize_campaign(p_campaign uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare
  c campaigns%rowtype;
  n integer;
begin
  select * into c from campaigns where id = p_campaign;
  if not found then return 0; end if;

  if c.mode = 'test' then
    insert into campaign_deliveries (campaign_id, calendar_id, email, is_test)
    select c.id, c.calendar_id, e, true
    from unnest(c.test_recipients) as e
    on conflict do nothing;
  else
    insert into campaign_deliveries (campaign_id, calendar_id, client_id, email, is_correction)
    select c.id, c.calendar_id, cl.id, cl.email, c.is_correction
    from client_group_members m
    join clients cl on cl.id = m.client_id
    where m.group_id = c.group_id
      and cl.status = 'active'
      and cl.unsubscribed_at is null
    on conflict do nothing;
  end if;

  select count(*) into n from campaign_deliveries where campaign_id = c.id;
  update campaigns
     set total_recipients = n,
         started_at = coalesce(started_at, now())
   where id = c.id;
  return n;
end $$;

-- Reserva um lote de envios pendentes (FOR UPDATE SKIP LOCKED: execuções paralelas não pegam o mesmo)
create or replace function claim_deliveries(p_limit integer) returns setof campaign_deliveries
language sql security definer set search_path = public as $$
  update campaign_deliveries d
     set status = 'sending', attempts = d.attempts + 1, updated_at = now()
   where d.id in (
     select x.id from campaign_deliveries x
     join campaigns c on c.id = x.campaign_id
     where x.status = 'pending' and x.next_attempt_at <= now() and c.status = 'processing'
     order by x.next_attempt_at
     limit p_limit
     for update of x skip locked
   )
  returning d.*;
$$;

-- Envio que travou no meio (ex.: queda do servidor) volta para a fila.
-- O Resend recebe a mesma chave de idempotência, então não duplica.
create or replace function reset_stuck_deliveries() returns integer
language sql security definer set search_path = public as $$
  with r as (
    update campaign_deliveries
       set status = 'pending', next_attempt_at = now()
     where status = 'sending' and updated_at < now() - interval '15 minutes'
    returning 1
  )
  select count(*)::int from r;
$$;

-- Fecha as campanhas sem envios pendentes e atualiza os totais
create or replace function finalize_campaigns() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update campaigns c
     set sent_count   = s.ok,
         failed_count = s.bad,
         status = case when s.bad = 0 then 'completed'::campaign_status
                       when s.ok = 0 then 'failed'::campaign_status
                       else 'partial'::campaign_status end,
         finished_at = now()
    from (
      select campaign_id,
             count(*) filter (where status in ('sent', 'delivered')) as ok,
             count(*) filter (where status in ('failed', 'bounced', 'complained')) as bad,
             count(*) filter (where status in ('pending', 'sending')) as open
      from campaign_deliveries group by campaign_id
    ) s
   where s.campaign_id = c.id and c.status = 'processing' and s.open = 0 and c.started_at is not null;
  get diagnostics n = row_count;

  -- Campanha sem nenhum destinatário também é concluída
  update campaigns set status = 'completed', finished_at = now()
   where status = 'processing' and started_at is not null and total_recipients = 0;

  -- Totais parciais das que ainda estão rodando
  update campaigns c
     set sent_count = s.ok, failed_count = s.bad
    from (
      select campaign_id,
             count(*) filter (where status in ('sent', 'delivered')) as ok,
             count(*) filter (where status in ('failed', 'bounced', 'complained')) as bad
      from campaign_deliveries group by campaign_id
    ) s
   where s.campaign_id = c.id and c.status = 'processing';
  return n;
end $$;

-- Só o servidor (service role) mexe na fila
revoke all on function claim_due_campaigns() from public, anon, authenticated;
revoke all on function materialize_campaign(uuid) from public, anon, authenticated;
revoke all on function claim_deliveries(integer) from public, anon, authenticated;
revoke all on function reset_stuck_deliveries() from public, anon, authenticated;
revoke all on function finalize_campaigns() from public, anon, authenticated;
grant execute on function claim_due_campaigns() to service_role;
grant execute on function materialize_campaign(uuid) to service_role;
grant execute on function claim_deliveries(integer) to service_role;
grant execute on function reset_stuck_deliveries() to service_role;
grant execute on function finalize_campaigns() to service_role;

grant select, insert, update, delete on campaigns, campaign_deliveries, email_events, settings to authenticated;
grant all on campaigns, campaign_deliveries, email_events, settings, clients to service_role;

-- =====================================================================
-- Agendador: a cada 5 minutos o banco chama o site para processar a fila.
-- Rode DEPOIS que o site com a Etapa 4 estiver no ar.
-- Se o endereço do site mudar, rode de novo trocando a URL abaixo.
-- =====================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('bravio-envios')
where exists (select 1 from cron.job where jobname = 'bravio-envios');

select cron.schedule(
  'bravio-envios',
  '*/5 * * * *',
  $$
  select net.http_get(
    url := 'https://bravio-calendar.vercel.app/api/cron/dispatch',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select value from private.app_secrets where key = 'cron')
    ),
    timeout_milliseconds := 60000
  );
  $$
);

-- Etapa 5 — configurações
-- Os dados públicos da empresa (nome, site, contato) aparecem no rodapé do site para qualquer visitante.
grant select on settings to anon;
create policy "dados da empresa são públicos" on settings
  for select to anon
  using (key = 'company');

insert into settings (key, value) values
  ('company', '{"name": "Bravio", "site": null, "email": null, "whatsapp": null}')
on conflict (key) do nothing;

-- =====================================================================
-- Avisos de vencimento (avulsos), por e-mail e WhatsApp
-- =====================================================================

-- Cliente pode recusar avisos pelo WhatsApp (o e-mail tem o descadastro próprio)
alter table clients add column if not exists whatsapp_opt_out boolean not null default false;

-- Listas personalizadas de empresas (ex.: "FEEF/FAIN")
create table client_lists (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (length(trim(name)) > 0),
  created_by  uuid references auth.users (id),
  created_at  timestamptz not null default now()
);

create table client_list_members (
  list_id    uuid not null references client_lists (id) on delete cascade,
  client_id  uuid not null references clients (id) on delete cascade,
  primary key (list_id, client_id)
);

create type notice_audience as enum ('regime', 'clients', 'list', 'test');
create type notice_channel  as enum ('email', 'whatsapp');

create table notices (
  id               uuid primary key default gen_random_uuid(),
  title            text not null check (length(trim(title)) > 0),
  message          text not null check (length(trim(message)) > 0),
  due_date         date,
  image_path       text,
  send_at          timestamptz not null,
  channels         notice_channel[] not null check (cardinality(channels) > 0),
  audience         notice_audience not null,
  regime_id        smallint references tax_regimes (id),
  list_id          uuid references client_lists (id) on delete set null,
  test_emails      citext[],
  test_whatsapps   text[],
  status           campaign_status not null default 'scheduled',
  total_recipients integer not null default 0,
  sent_count       integer not null default 0,
  failed_count     integer not null default 0,
  started_at       timestamptz,
  finished_at      timestamptz,
  created_by       uuid references auth.users (id),
  created_at       timestamptz not null default now(),
  constraint notices_regime_required check (audience <> 'regime' or regime_id is not null),
  constraint notices_list_required check (audience <> 'list' or list_id is not null)
);
create index notices_due_idx on notices (status, send_at);

-- Empresas escolhidas uma a uma (audience = 'clients')
create table notice_targets (
  notice_id  uuid not null references notices (id) on delete cascade,
  client_id  uuid not null references clients (id) on delete cascade,
  primary key (notice_id, client_id)
);

create table notice_deliveries (
  id                   uuid primary key default gen_random_uuid(),
  notice_id            uuid not null references notices (id) on delete cascade,
  client_id            uuid references clients (id) on delete set null,
  channel              notice_channel not null,
  address              text not null,          -- e-mail ou WhatsApp (só dígitos)
  status               delivery_status not null default 'pending',
  attempts             smallint not null default 0,
  next_attempt_at      timestamptz not null default now(),
  last_error           text,
  provider_message_id  text,
  sent_at              timestamptz,
  updated_at           timestamptz not null default now(),
  constraint notice_deliveries_unique unique (notice_id, channel, address)
);
create index notice_deliveries_queue_idx on notice_deliveries (status, next_attempt_at);
create trigger notice_deliveries_updated_at before update on notice_deliveries
  for each row execute function set_updated_at();

-- ---------------------------------------------------------------------
-- Segurança
-- ---------------------------------------------------------------------
alter table client_lists        enable row level security;
alter table client_list_members enable row level security;
alter table notices             enable row level security;
alter table notice_targets      enable row level security;
alter table notice_deliveries   enable row level security;

create policy "equipe gerencia listas" on client_lists for all using (is_staff()) with check (is_staff());
create policy "equipe gerencia membros de listas" on client_list_members for all using (is_staff()) with check (is_staff());
create policy "equipe gerencia avisos" on notices for all using (is_staff()) with check (is_staff());
create policy "equipe gerencia destinatários de avisos" on notice_targets for all using (is_staff()) with check (is_staff());
create policy "equipe lê envios de avisos" on notice_deliveries for select using (is_staff());

grant select, insert, update, delete on client_lists, client_list_members, notices, notice_targets to authenticated;
grant select on notice_deliveries to authenticated;
grant all on client_lists, client_list_members, notices, notice_targets, notice_deliveries to service_role;

-- ---------------------------------------------------------------------
-- Fila dos avisos (mesmas garantias da fila de calendários)
-- ---------------------------------------------------------------------
create or replace function claim_due_notices() returns setof notices
language sql security definer set search_path = public as $$
  update notices set status = 'processing'
   where status = 'scheduled' and send_at <= now()
  returning *;
$$;

-- Gera os envios: um por cliente e canal. Ignora inativos; e-mail ignora descadastrados;
-- WhatsApp ignora quem não tem número ou recusou avisos por WhatsApp.
create or replace function materialize_notice(p_notice uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare
  n notices%rowtype;
  total integer;
begin
  select * into n from notices where id = p_notice;
  if not found then return 0; end if;

  if n.audience = 'test' then
    if 'email' = any (n.channels) then
      insert into notice_deliveries (notice_id, channel, address)
      select n.id, 'email', lower(e) from unnest(coalesce(n.test_emails, '{}')) as e
      on conflict do nothing;
    end if;
    if 'whatsapp' = any (n.channels) then
      insert into notice_deliveries (notice_id, channel, address)
      select n.id, 'whatsapp', w from unnest(coalesce(n.test_whatsapps, '{}')) as w
      on conflict do nothing;
    end if;
  else
    with audience as (
      select cl.* from clients cl
      where cl.status = 'active'
        and (
          (n.audience = 'regime' and exists (
             select 1 from client_group_members m
             join distribution_groups g on g.id = m.group_id
             where m.client_id = cl.id and g.regime_id = n.regime_id and g.active))
          or (n.audience = 'clients' and exists (
             select 1 from notice_targets t where t.notice_id = n.id and t.client_id = cl.id))
          or (n.audience = 'list' and exists (
             select 1 from client_list_members lm where lm.list_id = n.list_id and lm.client_id = cl.id))
        )
    ),
    ins_email as (
      insert into notice_deliveries (notice_id, client_id, channel, address)
      select n.id, a.id, 'email', a.email::text from audience a
      where 'email' = any (n.channels) and a.unsubscribed_at is null
      on conflict do nothing
      returning 1
    )
    insert into notice_deliveries (notice_id, client_id, channel, address)
    select n.id, a.id, 'whatsapp', a.whatsapp from audience a
    where 'whatsapp' = any (n.channels) and a.whatsapp is not null and not a.whatsapp_opt_out
    on conflict do nothing;
  end if;

  select count(*) into total from notice_deliveries where notice_id = n.id;
  update notices set total_recipients = total, started_at = coalesce(started_at, now()) where id = n.id;
  return total;
end $$;

create or replace function claim_notice_deliveries(p_limit integer) returns setof notice_deliveries
language sql security definer set search_path = public as $$
  update notice_deliveries d
     set status = 'sending', attempts = d.attempts + 1, updated_at = now()
   where d.id in (
     select x.id from notice_deliveries x
     join notices n on n.id = x.notice_id
     where x.status = 'pending' and x.next_attempt_at <= now() and n.status = 'processing'
     order by x.next_attempt_at
     limit p_limit
     for update of x skip locked
   )
  returning d.*;
$$;

create or replace function reset_stuck_notice_deliveries() returns integer
language sql security definer set search_path = public as $$
  with r as (
    update notice_deliveries set status = 'pending', next_attempt_at = now()
     where status = 'sending' and updated_at < now() - interval '15 minutes'
    returning 1
  )
  select count(*)::int from r;
$$;

create or replace function finalize_notices() returns integer
language plpgsql security definer set search_path = public as $$
declare k integer;
begin
  with s as (
    select notice_id,
           count(*) filter (where status in ('sent', 'delivered')) as ok,
           count(*) filter (where status in ('failed', 'bounced', 'complained')) as bad,
           count(*) filter (where status in ('pending', 'sending')) as open
    from notice_deliveries group by notice_id
  )
  update notices n
     set sent_count = s.ok, failed_count = s.bad,
         status = case when s.open > 0 then n.status
                       when s.bad = 0 then 'completed'::campaign_status
                       when s.ok = 0 then 'failed'::campaign_status
                       else 'partial'::campaign_status end,
         finished_at = case when s.open = 0 then now() else n.finished_at end
    from s
   where s.notice_id = n.id and n.status = 'processing' and n.started_at is not null;
  get diagnostics k = row_count;

  update notices set status = 'completed', finished_at = now()
   where status = 'processing' and started_at is not null and total_recipients = 0;
  return k;
end $$;

revoke all on function claim_due_notices() from public, anon, authenticated;
revoke all on function materialize_notice(uuid) from public, anon, authenticated;
revoke all on function claim_notice_deliveries(integer) from public, anon, authenticated;
revoke all on function reset_stuck_notice_deliveries() from public, anon, authenticated;
revoke all on function finalize_notices() from public, anon, authenticated;
grant execute on function claim_due_notices() to service_role;
grant execute on function materialize_notice(uuid) to service_role;
grant execute on function claim_notice_deliveries(integer) to service_role;
grant execute on function reset_stuck_notice_deliveries() to service_role;
grant execute on function finalize_notices() to service_role;

-- Configuração do WhatsApp (número trocável pelo painel; o token fica na Vercel)
insert into settings (key, value) values
  ('whatsapp', '{"enabled": false, "phone_number_id": null, "display_number": null, "template_name": "aviso_vencimento", "template_language": "pt_BR"}')
on conflict (key) do nothing;


-- ===== 20261210000200_whatsapp_manual.sql =====
-- WhatsApp manual: a equipe envia pelo próprio WhatsApp (botão que abre a conversa pronta)
-- e o sistema registra quem já recebeu.

alter table notices add column if not exists manual_whatsapp boolean not null default false;
alter table notices alter column channels set default '{}';
alter table notices drop constraint if exists notices_channels_check;
alter table notices add constraint notices_channels_check check (cardinality(channels) > 0 or manual_whatsapp);

create table if not exists whatsapp_manual_sends (
  id           uuid primary key default gen_random_uuid(),
  notice_id    uuid references notices (id) on delete cascade,
  calendar_id  uuid references calendars (id) on delete cascade,
  client_id    uuid not null references clients (id) on delete cascade,
  sent_by      uuid references auth.users (id),
  sent_at      timestamptz not null default now(),
  constraint whatsapp_manual_one_target check ((notice_id is null) <> (calendar_id is null))
);
create unique index if not exists whatsapp_manual_notice_client on whatsapp_manual_sends (notice_id, client_id) where notice_id is not null;
create unique index if not exists whatsapp_manual_calendar_client on whatsapp_manual_sends (calendar_id, client_id) where calendar_id is not null;

alter table whatsapp_manual_sends enable row level security;
create policy "equipe gerencia envios manuais" on whatsapp_manual_sends for all using (is_staff()) with check (is_staff());
grant select, insert, update, delete on whatsapp_manual_sends to authenticated;
grant all on whatsapp_manual_sends to service_role;


-- ===== 20261210000300_lembretes_whatsapp.sql =====
-- Lembretes do WhatsApp manual: no dia e hora programados, a equipe recebe
-- um e-mail com o botão para a lista de envio pronta.

create table if not exists whatsapp_reminders (
  id           uuid primary key default gen_random_uuid(),
  notice_id    uuid references notices (id) on delete cascade,
  calendar_id  uuid references calendars (id) on delete cascade,
  remind_at    timestamptz not null,
  sent_at      timestamptz,
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  constraint whatsapp_reminders_one_target check ((notice_id is null) <> (calendar_id is null))
);

-- No máximo um lembrete pendente por aviso e por calendário
create unique index if not exists whatsapp_reminders_notice_pending on whatsapp_reminders (notice_id) where notice_id is not null and sent_at is null;
create unique index if not exists whatsapp_reminders_calendar_pending on whatsapp_reminders (calendar_id) where calendar_id is not null and sent_at is null;
create index if not exists whatsapp_reminders_due on whatsapp_reminders (remind_at) where sent_at is null;

alter table whatsapp_reminders enable row level security;
drop policy if exists "equipe gerencia lembretes" on whatsapp_reminders;
create policy "equipe gerencia lembretes" on whatsapp_reminders for all using (is_staff()) with check (is_staff());
grant select, insert, update, delete on whatsapp_reminders to authenticated;
grant all on whatsapp_reminders to service_role;


-- ===== 20261215000000_tipo_aviso.sql =====
-- Tipo de aviso: texto que aparece na arte padrão e no e-mail ("Aviso de vencimento", "Comunicado"…)
alter table notices add column if not exists label text;
alter table notices drop constraint if exists notices_label_length;
alter table notices add constraint notices_label_length check (label is null or char_length(label) between 1 and 40);


-- ===== 20261215000100_regime_mei.sql =====
-- Regime MEI (Microempreendedor Individual), com o grupo de envio dos seus clientes.
-- No site público, o regime só aparece quando tiver o primeiro calendário publicado.
insert into tax_regimes (slug, name, card_title, sort_order, active)
values ('mei', 'MEI', 'Microempreendedores Individuais (MEI)', 3, true)
on conflict (slug) do nothing;

insert into distribution_groups (name, regime_id, active)
select 'Clientes MEI', id, true from tax_regimes where slug = 'mei'
on conflict (name) do nothing;


-- ===== 20261230000000_cadastro_site.sql =====
-- Cadastro pelo site: "Gostaria de receber o calendário e avisos por e-mail?"
-- O pedido fica pendente até a pessoa confirmar pelo link enviado ao e-mail (dupla confirmação).

-- De onde veio o cliente
alter table clients add column if not exists source text not null default 'painel';
alter table clients drop constraint if exists clients_source_check;
alter table clients add constraint clients_source_check check (source in ('painel', 'importacao', 'site'));

create table if not exists signup_requests (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 2 and 120),
  company       text check (company is null or char_length(company) <= 160),
  email         citext not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  whatsapp      text check (whatsapp is null or whatsapp ~ '^\d{12,13}$'),
  regimes       text[] not null check (cardinality(regimes) between 1 and 5),
  token         uuid not null unique default gen_random_uuid(),
  ip_hash       text,
  consent_at    timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  confirmed_at  timestamptz,
  client_id     uuid references clients (id) on delete set null
);
create index if not exists signup_requests_ip on signup_requests (ip_hash, created_at);
create index if not exists signup_requests_email on signup_requests (email, created_at);

-- Só a equipe lê; o site grava pelo servidor (chave de serviço)
alter table signup_requests enable row level security;
drop policy if exists "equipe lê cadastros do site" on signup_requests;
create policy "equipe lê cadastros do site" on signup_requests for select using (is_staff());
grant select on signup_requests to authenticated;
grant all on signup_requests to service_role;
