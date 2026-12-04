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
