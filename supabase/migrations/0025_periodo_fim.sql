-- 0025 · Fim do período pago atual (2026-12-01): "Next payment on <data>" na página Subscription.
--
-- O Stripe diz quando acaba o período que o membro já pagou (current_period_end); é nesse dia que cobra o
-- seguinte. Até agora não o guardávamos. O webhook (stripe-webhook, sincronizarSubscricao) passa a gravá-lo em
-- subscricoes.periodo_fim, e recalcular_subscritor copia-o para subscritores.periodo_fim, que o membro lê com a
-- sua sessão (a mesma RLS de sempre: só a sua própria linha). Subscrição cancelada no fim do período: a página
-- mostra "Access until <acesso_fim>", como já acontecia no aviso.
--
-- Aplicar ANTES de publicar a função:  supabase db query --linked --file supabase/migrations/0025_periodo_fim.sql
-- Idempotente. Reverter: voltar a correr a função de 0017 e
--   alter table public.subscritores drop column if exists periodo_fim; alter table public.subscricoes drop column if exists periodo_fim;

alter table public.subscricoes  add column if not exists periodo_fim timestamptz;
alter table public.subscritores add column if not exists periodo_fim timestamptz;
comment on column public.subscricoes.periodo_fim  is 'Fim do período pago atual (current_period_end do Stripe): dia do próximo pagamento.';
comment on column public.subscritores.periodo_fim is 'Fim do período pago atual da subscrição que dá o acesso (copiado de subscricoes por recalcular_subscritor).';

-- A mesma função da 0017, mais periodo_fim.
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
      em_atraso_desde = d.em_atraso_desde, acesso_fim = d.cancel_at, teste_fim = d.teste_fim, periodo_fim = d.periodo_fim
     where email = p_email returning * into r;
  else
    update public.subscritores set origem = 'click', estado = c.estado,
      stripe_customer_id = c.stripe_customer_id, stripe_subscription_id = c.stripe_subscription_id,
      em_atraso_desde = c.em_atraso_desde, acesso_fim = c.cancel_at, teste_fim = c.teste_fim, periodo_fim = c.periodo_fim
     where email = p_email returning * into r;
  end if;
  return r;
end $$;
revoke all on function public.recalcular_subscritor(text) from public, anon, authenticated;
grant execute on function public.recalcular_subscritor(text) to service_role;
