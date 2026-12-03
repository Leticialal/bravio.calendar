-- Calendário oficial de Dezembro/2026 — Simples Nacional (transcrição da peça enviada pela Bravio)
with c as (
  insert into calendars (regime_id, year, month, status, published_at)
  select id, 2026, 12, 'published', now() from tax_regimes where slug = 'simples-nacional'
  on conflict (regime_id, year, month) do nothing
  returning id
)
insert into calendar_obligations (calendar_id, due_date, name, sort_order)
select c.id, v.d::date, v.n, v.o
from c, (values
  ('2026-12-09', 'ICMS ST Entrada', 1),
  ('2026-12-15', 'ICMS Fronteira', 2),
  ('2026-12-18', 'INSS e FGTS', 3),
  ('2026-12-21', 'Simples Nacional', 4),
  ('2026-12-31', 'Parcelamentos Federais', 5)
) as v(d, n, o);
