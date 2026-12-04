-- =====================================================================
-- Agendador: a cada 5 minutos o banco chama o site para processar a fila.
-- Rode DEPOIS que o site com a Etapa 4 estiver no ar.
-- Se o endereço do site mudar, rode de novo trocando a URL abaixo.
-- =====================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('bravio-envios')
where exists (select 1 from cron.job where jobname = 'bravio-envios');

select cron.schedule(
  'bravio-envios',
  '*/5 * * * *',
  $$
  select net.http_get(
    url := 'https://bravio-calendar.vercel.app/api/cron/dispatch',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select value from private.app_secrets where key = 'cron')
    ),
    timeout_milliseconds := 60000
  );
  $$
);
