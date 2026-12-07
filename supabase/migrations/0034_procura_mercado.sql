-- 0034 · Procura por mercado na página da coleção (coluna "Demand" da tabela Markets), 2026-12-06.
--
-- Até aqui a plataforma só recebia o total (trends_validados / trends_total). O estado da procura em cada país
-- (✅ / ⚠️ / ❌ na tabela "País | Score | Trends" da nota da coleção) ficava no vault. Passa a vir numa coluna:
--
--   feed_dia.procura_mercado  jsonb  {"GB": "ok", "DK": "fraco", "FR": "sem", ...}
--       ok    = procura confirmada (✅)        → a página mostra "Confirmed"
--       fraco = procura fraca ou a descer (⚠️) → "Weak"
--       sem   = sem procura (❌)               → "Not found"
--     Um mercado sem medição não entra no objeto (a célula fica vazia). Coluna vazia = a tabela Markets fica como
--     era, sem a coluna "Demand".
--
-- Leitura: a mesma RLS de feed_dia, como scores_mercado (membros com acesso; no teste grátis só a lista mais
-- recente). Não há permissões por coluna em feed_dia e a função pública colecao_publica() escolhe os campos um a
-- um, por isso a coluna nova não sai para a página pública.
-- Escrita: só a service role (rotina e scripts/preencher_pagina_colecao.py).
--
-- Número 0034: a 0033 é a do logo das lojas (PR 80); a 0035 é a dos winning ads (PR 82).
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0034_procura_mercado.sql
-- Idempotente. Não altera dados existentes.
-- Reverter: alter table public.feed_dia drop column if exists procura_mercado;

alter table public.feed_dia
  add column if not exists procura_mercado jsonb
    check (procura_mercado is null or jsonb_typeof(procura_mercado) = 'object');

comment on column public.feed_dia.procura_mercado is 'Procura por mercado, {"GB": "ok", "DK": "fraco", "FR": "sem"}: ok = confirmada (✅), fraco = fraca (⚠️), sem = sem procura (❌). Mercado sem medição fica de fora. Da tabela de mercados da nota da coleção.';
