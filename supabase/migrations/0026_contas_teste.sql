-- 0026 · Contas de teste (2026-12-01): ficam com acesso, mas fora das contagens, das métricas e dos e-mails.
--
-- subscritores.is_test = true marca uma conta de teste do dono. A conta continua a entrar na área de membros
-- (a RLS não muda), mas as funções deixam de a contar e de lhe escrever: email-diario (e-mail diário), reconciliar
-- (contagens e alertas por falta de subscrição no Stripe real), admin-click (lista e totais de clientes Click) e
-- stripe-webhook (reenvio de boas-vindas). Não há cobranças a excluir aqui: quem cobra é o Stripe.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0026_contas_teste.sql
-- Idempotente. Reverter: alter table public.subscritores drop column if exists is_test;

alter table public.subscritores add column if not exists is_test boolean not null default false;
comment on column public.subscritores.is_test is
  'Conta de teste do dono: mantém o acesso, mas não entra em contagens, métricas, e-mails nem alertas.';

-- As duas contas de teste identificadas a 2026-12-01 (plano Click, subscrições que não existem no Stripe em modo real).
update public.subscritores
   set is_test = true
 where origem = 'click'
   and email like 'afon%@gmail.com'
   and (stripe_subscription_id like 'sub_1UcjWG%' or stripe_subscription_id like 'sub_1Ucj59%');
