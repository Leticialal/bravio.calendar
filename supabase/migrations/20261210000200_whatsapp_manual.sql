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
