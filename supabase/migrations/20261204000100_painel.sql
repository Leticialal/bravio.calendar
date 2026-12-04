-- Etapa 2 — painel da equipe
-- Nome original do arquivo enviado (exibido no histórico)
alter table calendar_versions add column if not exists original_name text;

-- Substitui os vencimentos de um calendário numa única transação
-- (se uma data estiver errada, nada é apagado). Roda com as permissões de quem chama (RLS vale).
create or replace function replace_obligations(p_calendar_id uuid, p_items jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from calendar_obligations where calendar_id = p_calendar_id;
  insert into calendar_obligations (calendar_id, due_date, name, sort_order)
  select p_calendar_id, (i->>'dueDate')::date, trim(i->>'name'), (row_number() over ())::smallint
  from jsonb_array_elements(p_items) as i;
end $$;

grant execute on function replace_obligations(uuid, jsonb) to authenticated;

-- A equipe registra as próprias ações na auditoria (só como ela mesma)
create policy "equipe registra auditoria" on audit_log
  for insert to authenticated
  with check (is_staff() and actor = auth.uid());
