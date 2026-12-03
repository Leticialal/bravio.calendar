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
