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
