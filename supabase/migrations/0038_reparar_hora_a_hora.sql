-- 0038 · Reparação de hora a hora (2026-12-06).
--
-- A reconciliação (Edge Function reconciliar) passou a registar sozinha uma subscrição que existe no Stripe e falta na
-- base (reconciliar/reparar.ts). O job diário 'provendrop-reconciliar' (06:30 UTC) já o faz; este job novo chama a
-- mesma função de hora a hora (ao minuto 40) com ?so_reparar=1: só a reparação, sem o relatório nem os alertas diários.
-- Assim quem pagou e ficou sem registo (evento do Stripe perdido) espera no máximo cerca de 1 hora, em vez de 1 dia.
--
-- Não muda tabelas, funções nem os outros jobs. Usa as chaves que já existem em public.config
-- ('reconciliar_url' e 'cron_secret').
--
-- Aplicar:   supabase db query --linked --file supabase/migrations/0038_reparar_hora_a_hora.sql
-- Reverter:  select cron.unschedule(jobid) from cron.job where jobname = 'provendrop-reparar';

select cron.unschedule(jobid) from cron.job where jobname = 'provendrop-reparar';
select cron.schedule(
  'provendrop-reparar',
  '40 * * * *',
  $cron$
    select net.http_post(
      url     := (select valor from public.config where chave = 'reconciliar_url') || '?so_reparar=1',
      headers := jsonb_build_object(
                   'Content-Type', 'application/json',
                   'x-cron-secret', (select valor from public.config where chave = 'cron_secret')),
      body    := '{}'::jsonb,
      timeout_milliseconds := 30000
    );
  $cron$
);
