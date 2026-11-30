-- 0023 · Sequência de e-mails para quem pede a amostra e não subscreve (2026-11-30).
--
-- Textos: docs/emails-leads.md (dias 2, 4 e 7, inglês ou PT-PT conforme leads.origem). Envia a Edge Function
-- sequencia-leads, uma vez por dia às 11:00 de Lisboa (depois do e-mail diário das 09:00), no máximo 50 por dia
-- (plano grátis do Resend, partilhado com o e-mail diário). Cada e-mail sai no máximo uma vez por pessoa: a coluna
-- seq_diaN_em guarda quando saiu. Não envia a quem cancelou (unsubscribed_em), a quem está em subscritores nem a quem
-- não recebeu a amostra.
--
-- O pg_cron chama a função às 10:05 e às 11:05 UTC: uma das duas é sempre as 11:05 de Lisboa (hora de inverno ou de
-- verão); a função só envia quando a hora de Lisboa é 11.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0023_sequencia_leads.sql
-- Idempotente. Reverter: select cron.unschedule('provendrop-sequencia-leads');
--   alter table public.leads drop column seq_dia2_em, drop column seq_dia4_em, drop column seq_dia7_em;
--   delete from public.config where chave = 'sequencia_leads_url';

alter table public.leads add column if not exists seq_dia2_em timestamptz;
alter table public.leads add column if not exists seq_dia4_em timestamptz;
alter table public.leads add column if not exists seq_dia7_em timestamptz;

insert into public.config (chave, valor)
values ('sequencia_leads_url', 'https://maljrfgnnhtrjunnwlre.supabase.co/functions/v1/sequencia-leads')
on conflict (chave) do update set valor = excluded.valor;

select cron.unschedule(jobid) from cron.job where jobname = 'provendrop-sequencia-leads';
select cron.schedule(
  'provendrop-sequencia-leads',
  '5 10,11 * * *',
  $cron$
    select net.http_post(
      url     := (select valor from public.config where chave = 'sequencia_leads_url'),
      headers := jsonb_build_object(
                   'Content-Type', 'application/json',
                   'x-cron-secret', (select valor from public.config where chave = 'cron_secret')),
      body    := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
  $cron$
);
