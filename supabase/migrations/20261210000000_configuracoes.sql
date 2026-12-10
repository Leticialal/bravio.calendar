-- Etapa 5 — configurações
-- Os dados públicos da empresa (nome, site, contato) aparecem no rodapé do site para qualquer visitante.
grant select on settings to anon;
create policy "dados da empresa são públicos" on settings
  for select to anon
  using (key = 'company');

insert into settings (key, value) values
  ('company', '{"name": "Bravio", "site": null, "email": null, "whatsapp": null}')
on conflict (key) do nothing;
