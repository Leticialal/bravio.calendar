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
