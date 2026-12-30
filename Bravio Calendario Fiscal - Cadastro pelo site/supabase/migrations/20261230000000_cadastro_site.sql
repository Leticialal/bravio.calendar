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
