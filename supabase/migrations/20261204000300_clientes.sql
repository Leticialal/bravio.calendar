-- Etapa 3 — clientes
alter table clients add column if not exists whatsapp text check (whatsapp is null or whatsapp ~ '^\d{12,13}$');
alter table clients alter column company_name drop not null;

create index if not exists clients_status_idx on clients (status);
create index if not exists client_group_members_group_idx on client_group_members (group_id);

-- Garante a permissão para colunas/tabelas novas
grant select, insert, update, delete on clients, client_group_members, import_jobs to authenticated;
