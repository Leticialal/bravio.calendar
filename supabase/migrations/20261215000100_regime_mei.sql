-- Regime MEI (Microempreendedor Individual), com o grupo de envio dos seus clientes.
-- No site público, o regime só aparece quando tiver o primeiro calendário publicado.
insert into tax_regimes (slug, name, card_title, sort_order, active)
values ('mei', 'MEI', 'Microempreendedores Individuais (MEI)', 3, true)
on conflict (slug) do nothing;

insert into distribution_groups (name, regime_id, active)
select 'Clientes MEI', id, true from tax_regimes where slug = 'mei'
on conflict (name) do nothing;
