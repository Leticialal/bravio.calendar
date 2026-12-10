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
