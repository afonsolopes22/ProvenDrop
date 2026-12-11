-- 0043 · Products: produtos single de lojas genéricas, as suas lojas e medições; etiqueta de orçamento (2026-12-11).
--
-- Separador "Products" da área de membros: UMA linha por produto (o mesmo produto em várias lojas genéricas vem
-- agrupado), com as lojas dentro da página do produto, e a etiqueta Low / Mid / High budget em produtos e coleções.
-- A rotina de pesquisa envia os dados com `publicar_plataforma.py --produtos base.json`.
--
--   * produtos: uma linha por produto. id_grupo é a chave do produto, p.ex. "loja.com/products/pull-col-roule"
--     (domínio + caminho, com "/" e "."): por isso é só text, sem nenhuma expressão regular. Um produto que sai
--     (terminou, fora, not ready, só lojas excluídas) é APAGADO pela rotina e leva as suas lojas e o seu histórico.
--   * produto_lojas: as lojas que vendem o produto (a rotina apaga as do grupo e volta a inseri-las).
--   * produto_historico: uma linha por produto e dia medido. Um dia sem medição não tem linha.
--   * feed_dia.orcamento: coluna nova ('low' | 'mid' | 'high'), com as coleções já enviadas etiquetadas a partir do
--     mercado de destaque. Não mexe em mais nenhuma coluna nem linha de feed_dia.
--
-- Sem medição = vazio, NUNCA 0: nenhuma coluna numérica tem valor por omissão.
-- Foto: a foto REAL do produto, copiada pela rotina para o bucket público "fotos"
-- (fotos/produtos/<id>-<32 hex>.jpg). Vazio: a app mostra um quadrado neutro, nunca uma imagem gerada.
--
-- Leitura (RLS): a mesma regra de feed_dia e das lojas (0032), public.membro_ativo_direto() (quem está com o
-- pagamento em atraso, bloqueado ou sem subscrição não lê nada). Escrita: nenhuma política; só a service role
-- (a rotina) escreve.
--
-- Número: 0043 e não 0039 (como dizia o pedido) porque a 0039, a 0040 e a 0041 já estão no main e a 0042 é a do
-- PR 96 (lojas_qualidade), já aplicada em produção.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0043_produtos.sql
-- Depois:   supabase db query --linked --file supabase/tests/rls_produtos.sql   (tem de dar "RLS_PRODUTOS PASS")
-- Idempotente: pode correr duas vezes; à segunda não escreve em nenhuma linha.
-- Reverter: drop table if exists public.produto_historico, public.produto_lojas, public.produtos;
--           alter table public.feed_dia drop column if exists orcamento; drop function if exists public.orcamento_de_mercado(text);

create table if not exists public.produtos (
  id_grupo         text        primary key,
  titulo           text,
  nicho            text        check (nicho in ('Roupa Feminina', 'Roupa Masculina', 'House Decor')),
  mercado_destaque text        check (mercado_destaque ~ '^[A-Z]{2}$'),
  orcamento        text        check (orcamento in ('low', 'mid', 'high')),
  estado           text        not null check (estado in ('a bater', 'watching')),
  anuncios         integer     check (anuncios >= 0),
  dias_ativo       integer     check (dias_ativo >= 0),
  data_inicio      date,
  alcance_eu       integer     check (alcance_eu >= 0),
  alcance_n        integer     check (alcance_n >= 0),
  referencia       integer     check (referencia >= 0),
  preco_min        numeric     check (preco_min >= 0),
  preco_max        numeric     check (preco_max >= 0),
  moeda            text,
  imagem_url       text        check (imagem_url ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/fotos/produtos/[a-z0-9-]+-[0-9a-f]{32}\.jpg$'),
  atualizado_em    timestamptz not null
);
comment on table public.produtos is 'Produtos single de lojas genéricas que estão a bater (Products). Uma linha por produto; o mesmo produto em várias lojas vem agrupado. id_grupo = "loja.com/products/handle". Os que saem são apagados pela rotina.';
comment on column public.produtos.estado is '"a bater" (alcance ≥ referência) ou "watching" (50 a 99 % da referência). Os outros estados nunca chegam à plataforma.';
comment on column public.produtos.alcance_n is 'Em quantos anúncios o alcance foi medido ("from N of M ads"; M = anuncios).';
comment on column public.produtos.referencia is 'O alcance de referência para o mercado e os dias do produto (tabela do Afonso). Vazio: sem tabela para esse mercado.';
comment on column public.produtos.imagem_url is 'A foto real do produto (a da loja com mais anúncios), copiada pela rotina para o bucket público "fotos". Vazio: quadrado neutro na app.';

create table if not exists public.produto_lojas (
  id_grupo     text    not null references public.produtos (id_grupo) on delete cascade,
  link_produto text    not null check (link_produto ~ '^https://'),
  loja         text    check (loja = lower(loja) and loja ~ '^[a-z0-9.-]+\.[a-z0-9-]+$' and loja !~ '^www\.'),
  anuncios     integer check (anuncios >= 0),
  data_inicio  date,
  alcance_eu   integer check (alcance_eu >= 0),
  meta_page_id text    check (meta_page_id ~ '^[0-9]{5,20}$'),
  primary key (id_grupo, link_produto)
);
comment on table public.produto_lojas is 'As lojas genéricas que vendem cada produto. loja = domínio sem "www." e em minúsculas. A rotina substitui a lista inteira do produto.';

create table if not exists public.produto_historico (
  id_grupo        text    not null references public.produtos (id_grupo) on delete cascade,
  dia             date    not null,
  anuncios_ativos integer check (anuncios_ativos >= 0),
  alcance_eu      integer check (alcance_eu >= 0),
  primary key (id_grupo, dia)
);
comment on table public.produto_historico is 'Anúncios ativos (e alcance, quando medido) de cada produto por dia. Sem medição = sem linha ou valor vazio, nunca 0 inventado.';

create index if not exists produtos_estado_orcamento on public.produtos (estado, orcamento);
create index if not exists produtos_mercado          on public.produtos (mercado_destaque);
create index if not exists produto_lojas_grupo       on public.produto_lojas (id_grupo);
create index if not exists produto_historico_grupo_dia on public.produto_historico (id_grupo, dia);

alter table public.produtos          enable row level security;
alter table public.produto_lojas     enable row level security;
alter table public.produto_historico enable row level security;

revoke all on table public.produtos, public.produto_lojas, public.produto_historico from anon, public;
revoke all on table public.produtos, public.produto_lojas, public.produto_historico from authenticated;
grant select on table public.produtos, public.produto_lojas, public.produto_historico to authenticated;
grant all    on table public.produtos, public.produto_lojas, public.produto_historico to service_role;

drop policy if exists "produtos so para membros com acesso" on public.produtos;
create policy "produtos so para membros com acesso" on public.produtos
  for select to authenticated using (public.membro_ativo_direto());

drop policy if exists "lojas dos produtos so para membros com acesso" on public.produto_lojas;
create policy "lojas dos produtos so para membros com acesso" on public.produto_lojas
  for select to authenticated using (public.membro_ativo_direto());

drop policy if exists "historico dos produtos so para membros com acesso" on public.produto_historico;
create policy "historico dos produtos so para membros com acesso" on public.produto_historico
  for select to authenticated using (public.membro_ativo_direto());

-- ── feed_dia.orcamento ──────────────────────────────────────────────────────────────────────────────
-- A etiqueta de orçamento de um mercado, como estava na folha do Afonso a 2026-12-10. Serve SÓ para etiquetar as
-- coleções enviadas antes desta migração (e para o teste o provar): daqui para a frente a rotina envia o valor,
-- a partir de `_dados/orcamento_mercados.json`. Mercado fora da folha (IE, FI…) ou vazio: sem etiqueta.
create or replace function public.orcamento_de_mercado(p_mercado text)
returns text language sql immutable set search_path = public as $$
  select case
    when upper(trim(p_mercado)) in ('DE', 'SE', 'US', 'GB') then 'high'
    when upper(trim(p_mercado)) in ('AT', 'NL', 'FR', 'ES', 'IT', 'CA', 'AU', 'NZ', 'CH') then 'mid'
    when upper(trim(p_mercado)) in ('DK', 'PT', 'PL', 'GR', 'CZ', 'HU', 'RO', 'HR', 'SI', 'SK', 'BG', 'LV', 'LT') then 'low'
  end;
$$;
comment on function public.orcamento_de_mercado(text) is 'Etiqueta de orçamento (low/mid/high) de um mercado, como na folha de 2026-12-10. Só para o backfill de feed_dia.orcamento (0043); a rotina usa o seu próprio ficheiro.';
revoke all on function public.orcamento_de_mercado(text) from public, anon, authenticated;
grant execute on function public.orcamento_de_mercado(text) to service_role;

alter table public.feed_dia add column if not exists orcamento text check (orcamento in ('low', 'mid', 'high'));
comment on column public.feed_dia.orcamento is 'Etiqueta de orçamento do mercado de destaque (low/mid/high), enviada pela rotina. Vazio: mercado fora da folha de orçamento.';
-- 0039: os membros leem feed_dia coluna a coluna; cada coluna nova precisa do seu GRANT.
grant select (orcamento) on public.feed_dia to authenticated;

-- As coleções já enviadas: só as que ainda não têm etiqueta e cujo mercado está na folha. À segunda vez não há
-- nenhuma nessas condições, por isso não escreve em nenhuma linha.
update public.feed_dia
   set orcamento = public.orcamento_de_mercado(mercado_destaque)
 where orcamento is null
   and public.orcamento_de_mercado(mercado_destaque) is not null;
