-- 0024 · Página de cada coleção na área de membros (app.html?c=<id>), 2026-12-01.
--
-- Ao carregar num cartão do Today ou numa linha da Library abre-se a página dessa coleção. A página usa os dados
-- que já estavam em feed_dia e mais estes, que até agora só existiam na nota da coleção (vault) ou dentro do kit:
--
--   feed_dia (mesma RLS de sempre: membros com acesso; no teste grátis só a lista mais recente)
--     scores_mercado   jsonb   nota por mercado, {"GB": 7.45, "US": 5.63, ...} (score_gb … score_dk da nota)
--     preco_min/max    numeric faixa de preços da loja para os produtos da coleção
--     moeda            text    moeda desses preços (EUR, GBP, USD, ...)
--     meta_page_id     text    identificador da página da loja na Meta: dá o link certo da Ad Library
--                              ("See their ads"); sem ele o botão não aparece
--     data_analise     date    dia em que a coleção foi analisada e aprovada (data da nota)
--     data_confirmacao date    dia da segunda verificação, 24 h depois (confirmada_em da nota)
--
--   colecao_kit (tabela nova, uma linha por id_curto): o conteúdo do kit que a página mostra.
--     fotos            text[]  endereços públicos das fotos de referência reduzidas, no bucket "fotos", com um
--                              token aleatório no nome (como imagem_url desde 2026-11-28: impossível de adivinhar)
--     prompt_criativos text    "1 - Creatives/Creative prompt.txt" do kit
--     prompt_video     text    "2 - Video prompt.txt" do kit
--   Leitura só para membros com o plano a correr, como a Library e o bucket "kits": no teste grátis o kit é
--   um por dia (conta-membro), por isso as fotos e os prompts de todas as coleções não podem vir pela base de dados.
--   Escrita só pela service role (rotina e scripts/preencher_pagina_colecao.py).
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0024_pagina_colecao.sql
-- Idempotente. Não altera dados existentes.
-- Reverter: drop table if exists public.colecao_kit; alter table public.feed_dia drop column if exists scores_mercado,
--           drop column if exists preco_min, drop column if exists preco_max, drop column if exists moeda,
--           drop column if exists meta_page_id, drop column if exists data_analise, drop column if exists data_confirmacao;

alter table public.feed_dia
  add column if not exists scores_mercado   jsonb,
  add column if not exists preco_min        numeric,
  add column if not exists preco_max        numeric,
  add column if not exists moeda            text,
  add column if not exists meta_page_id     text,
  add column if not exists data_analise     date,
  add column if not exists data_confirmacao date;

comment on column public.feed_dia.scores_mercado   is 'Nota por mercado (0-10), {"GB": 7.45, ...}. Da nota da coleção (score_gb … score_dk).';
comment on column public.feed_dia.preco_min        is 'Preço mais baixo da coleção na loja (moeda em moeda).';
comment on column public.feed_dia.preco_max        is 'Preço mais alto da coleção na loja (moeda em moeda).';
comment on column public.feed_dia.moeda            is 'Moeda de preco_min/preco_max (EUR, GBP, USD, ...).';
comment on column public.feed_dia.meta_page_id     is 'Id da página da loja na Meta (só algarismos). Link da Ad Library: view_all_page_id=<id>. Vazio = botão escondido.';
comment on column public.feed_dia.data_analise     is 'Dia em que a coleção foi analisada e aprovada (campo data da nota).';
comment on column public.feed_dia.data_confirmacao is 'Dia da segunda verificação, 24 h depois (confirmada_em da nota). Vazio = ainda não confirmada.';

create table if not exists public.colecao_kit (
  id_curto         text primary key check (id_curto ~ '^[A-HJ-NP-Z2-9]{6}$'),
  fotos            text[] not null default '{}',
  prompt_criativos text,
  prompt_video     text,
  atualizado_em    timestamptz not null default now()
);
comment on table public.colecao_kit is 'Conteúdo do kit mostrado na página da coleção: fotos de referência reduzidas (bucket "fotos") e os dois prompts. Só membros com o plano a correr (não no teste grátis).';

alter table public.colecao_kit enable row level security;
revoke all on table public.colecao_kit from anon, public;
grant select on table public.colecao_kit to authenticated;
grant all on table public.colecao_kit to service_role;

drop policy if exists "kit da colecao para membros com plano" on public.colecao_kit;
create policy "kit da colecao para membros com plano" on public.colecao_kit
  for select to authenticated
  using (public.membro_ativo_direto() and not public.membro_em_teste());
