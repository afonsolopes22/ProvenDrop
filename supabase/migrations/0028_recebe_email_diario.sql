-- 0028 · Quem recebe o e-mail diário (2026-12-04).
--
-- O plano Click inclui tudo o que o plano Platform inclui, e-mail diário incluído; até agora o envio das 09:00 só
-- chegava a quem tinha origem = 'direto'. A regra nova (decisão do Afonso): recebe quem PAGOU, enquanto o período
-- pago não acabou. NÃO é tem_acesso(): quem está em atraso ou em teste grátis entra na área de membros mas não
-- recebe o e-mail.
--
-- Esta função é o espelho em SQL de supabase/functions/_shared/recebe_email.ts, para consultas e verificações
-- (ex.: contar quem receberia hoje). O envio (função email-diario) usa a regra em TypeScript e NÃO depende desta
-- migração. Uma diferença, por não haver Stripe no SQL: 'ativo' sem periodo_fim guardado aqui dá false; no envio
-- essa pessoa só recebe se o Stripe confirmar a subscrição ativa e paga.
--
-- Não altera tem_acesso, membro_ativo_direto nem nenhuma política ou tabela.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0028_recebe_email_diario.sql
-- Idempotente. Reverter: drop function if exists public.recebe_email_diario(public.subscritores);

create or replace function public.recebe_email_diario(s public.subscritores) returns boolean
language sql stable as $$
  select s.is_test is not true
     and s.bloqueado_em is null
     and (s.origem = 'direto'
          or (s.origem = 'click' and s.estado_click = 'validado'))
     and coalesce(
           (s.estado = 'ativo' and s.periodo_fim > now())
           or (s.estado = 'cancelado' and s.acesso_fim > now()),
           false);
$$;
comment on function public.recebe_email_diario(public.subscritores) is
  'Recebe o e-mail diário: pagou e o período pago ainda não acabou (plano Platform, ou Click validado). Espelho de _shared/recebe_email.ts.';
revoke all on function public.recebe_email_diario(public.subscritores) from public, anon, authenticated;
grant execute on function public.recebe_email_diario(public.subscritores) to service_role;

-- Verificar (contagem por plano, sem e-mails):
--   select origem, count(*) from public.subscritores s
--    where public.recebe_email_diario(s) and user_id is not null group by 1 order by 1;
