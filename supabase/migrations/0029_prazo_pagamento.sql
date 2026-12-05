-- 0029 · Pagamento em atraso: 3 dias para regularizar (2026-12-04).
--
-- Até agora quem ficava em_atraso mantinha o acesso durante 7 dias (M1). A regra nova (decisão do Afonso):
--   * ao entrar em em_atraso a subscrição fica com um prazo: prazo_pagamento = falha + 3 dias (stripe-webhook);
--   * durante o prazo NÃO há acesso: tem_acesso() recusa em_atraso, logo feed_dia, verdes, colecao_historico,
--     colecao_terminada, colecao_kit e o bucket kits ficam fechados (todas as políticas passam por
--     membro_ativo_direto → tem_acesso). A pessoa continua a ler a PRÓPRIA linha de subscritores (política
--     "subscritor le o proprio registo", que não depende de tem_acesso): é de lá que o ecrã de pagamento tira o prazo;
--   * e-mails ao cliente uma só vez por atraso (aviso_atraso_em, aviso_ultimo_dia_em) e, passado o prazo, corte
--     (corte_em): a tarefa horária (stripe-webhook?atrasos=1) cancela no Stripe e deixa 'cancelado' com acesso_fim = prazo.
-- Lógica e textos: supabase/functions/_shared/atraso.ts.
--
-- Os campos do atraso vivem em subscricoes (um atraso por subscrição); recalcular_subscritor copia prazo_pagamento
-- para subscritores. Uma subscrição cortada por falta de pagamento fica com prazo_pagamento preenchido: é assim que
-- a área de membros distingue "Your subscription has ended" (pagamento) de um cancelamento normal.
--
-- Transição (uma vez): quem JÁ está em_atraso neste momento fica com prazo = agora + 3 dias; o e-mail da falha sai
-- na primeira passagem da tarefa horária (aviso_atraso_em ainda vazio).
--
-- Aplicar ANTES de publicar as funções:  supabase db query --linked --file supabase/migrations/0029_prazo_pagamento.sql
-- Idempotente (a transição só toca em quem não tem prazo). Reverter: voltar a correr tem_acesso() da 0017 e
-- recalcular_subscritor() da 0025; select cron.unschedule('provendrop-pagamentos-atraso');
--   alter table public.subscricoes drop column prazo_pagamento, drop column aviso_atraso_em, drop column aviso_ultimo_dia_em, drop column corte_em;
--   alter table public.subscritores drop column prazo_pagamento;

alter table public.subscricoes  add column if not exists prazo_pagamento     timestamptz;
alter table public.subscricoes  add column if not exists aviso_atraso_em     timestamptz;
alter table public.subscricoes  add column if not exists aviso_ultimo_dia_em timestamptz;
alter table public.subscricoes  add column if not exists corte_em            timestamptz;
alter table public.subscritores add column if not exists prazo_pagamento     timestamptz;
comment on column public.subscricoes.prazo_pagamento     is 'Fim do prazo para regularizar um pagamento em atraso: falha + 3 dias. Fica preenchido numa subscrição cortada por falta de pagamento.';
comment on column public.subscricoes.aviso_atraso_em     is 'Quando saiu o e-mail "payment failed" deste atraso (uma vez por atraso).';
comment on column public.subscricoes.aviso_ultimo_dia_em is 'Quando saiu o e-mail "1 day left" deste atraso (uma vez por atraso).';
comment on column public.subscricoes.corte_em            is 'Quando o atraso foi fechado sem pagamento (subscrição cancelada no Stripe; alerta Click enviado uma vez).';
comment on column public.subscritores.prazo_pagamento    is 'Prazo de pagamento da subscrição que define o estado (copiado de subscricoes por recalcular_subscritor): o ecrã de pagamento mostra os dias que faltam.';

-- ───────────────────────────────────────────────────────────────────
-- Acesso: em_atraso deixa de ter acesso (resto igual a 0017)
-- ───────────────────────────────────────────────────────────────────
create or replace function public.tem_acesso(s public.subscritores) returns boolean
language sql stable as $$
  select s.bloqueado_em is null
     and (s.origem = 'direto'
          or (s.origem = 'click' and s.estado_click = 'validado'))
     and s.estado in ('ativo', 'teste');
$$;
revoke all on function public.tem_acesso(public.subscritores) from public;

-- A mesma função da 0025, mais prazo_pagamento.
create or replace function public.recalcular_subscritor(p_email text) returns public.subscritores
language plpgsql security definer set search_path = public as $$
declare
  d public.subscricoes%rowtype;
  c public.subscricoes%rowtype;
  r public.subscritores%rowtype;
  tem_d boolean; tem_c boolean;
begin
  select * into d from public.subscricoes
   where email = p_email and origem = 'direto'
   order by case estado when 'ativo' then 0 when 'teste' then 1 when 'em_atraso' then 2 when 'incompleto' then 3 else 4 end, atualizado_em desc
   limit 1;
  tem_d := found;
  select * into c from public.subscricoes
   where email = p_email and origem = 'click'
   order by case estado when 'ativo' then 0 when 'teste' then 1 when 'em_atraso' then 2 when 'incompleto' then 3 else 4 end, atualizado_em desc
   limit 1;
  tem_c := found;

  if not tem_d and not tem_c then
    select * into r from public.subscritores where email = p_email;
    return r;
  end if;

  if tem_d and (d.estado <> 'cancelado' or not tem_c) then
    update public.subscritores set origem = 'direto', estado = d.estado,
      stripe_customer_id = d.stripe_customer_id, stripe_subscription_id = d.stripe_subscription_id,
      em_atraso_desde = d.em_atraso_desde, acesso_fim = d.cancel_at, teste_fim = d.teste_fim, periodo_fim = d.periodo_fim,
      prazo_pagamento = d.prazo_pagamento
     where email = p_email returning * into r;
  else
    update public.subscritores set origem = 'click', estado = c.estado,
      stripe_customer_id = c.stripe_customer_id, stripe_subscription_id = c.stripe_subscription_id,
      em_atraso_desde = c.em_atraso_desde, acesso_fim = c.cancel_at, teste_fim = c.teste_fim, periodo_fim = c.periodo_fim,
      prazo_pagamento = c.prazo_pagamento
     where email = p_email returning * into r;
  end if;
  return r;
end $$;
revoke all on function public.recalcular_subscritor(text) from public, anon, authenticated;
grant execute on function public.recalcular_subscritor(text) to service_role;

-- ───────────────────────────────────────────────────────────────────
-- Transição: quem já está em_atraso fica com 3 dias a contar de agora
-- ───────────────────────────────────────────────────────────────────
do $$
declare e text;
begin
  for e in
    update public.subscricoes set prazo_pagamento = now() + interval '3 days'
     where estado = 'em_atraso' and prazo_pagamento is null
    returning email
  loop
    perform public.recalcular_subscritor(e);
  end loop;
end $$;

-- ───────────────────────────────────────────────────────────────────
-- Tarefa horária: avisos e cortes (stripe-webhook?atrasos=1, como o varrimento das boas-vindas da 0004)
-- ───────────────────────────────────────────────────────────────────
select cron.unschedule(jobid) from cron.job where jobname = 'provendrop-pagamentos-atraso';
select cron.schedule(
  'provendrop-pagamentos-atraso',
  '20 * * * *',
  $cron$
    select net.http_post(
      url     := (select valor from public.config where chave = 'stripe_webhook_url') || '?atrasos=1',
      headers := jsonb_build_object(
                   'Content-Type', 'application/json',
                   'x-cron-secret', (select valor from public.config where chave = 'cron_secret')),
      body    := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
  $cron$
);

-- Verificar (só contagens e prazos, sem e-mails):
select origem, estado, count(*) as subscricoes, min(prazo_pagamento) as prazo
  from public.subscricoes where prazo_pagamento is not null group by 1, 2 order by 1, 2;
