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
