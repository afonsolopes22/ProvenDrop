-- 0036 · Trending: keywords a subir por país (pesquisas Google e anúncios Meta) (2026-12-06).
--
-- Separador "Trending" da área de membros: por país, as keywords que a rotina mede (Google Trends relativo 0-100 e
-- anúncios Meta que as mencionam), com a variação em 30 dias, e o detalhe de cada uma (gráfico de 12 meses, as
-- pesquisas relacionadas a subir e as coleções da ProvenDrop ligadas). A rotina envia os dados com
-- `publicar_plataforma.py --trending <ficheiro>`.
--
--   * trending_keywords: uma linha por país e keyword (a keyword na língua do país; keyword_en é a tradução que a
--     app mostra). d30 = variação das pesquisas em 30 dias, em %. pico_mes = mês (1-12) em que as pesquisas costumam
--     ter o pico. related = pesquisas relacionadas a subir. colecoes = links de coleções de lojas ligados à keyword.
--     Qualquer número pode vir vazio: sem medição = vazio, nunca 0 inventado.
--   * trending_series: uma linha por país, keyword e semana. google = índice relativo do Google Trends (0-100);
--     anuncios_meta = anúncios Meta ativos que mencionam a keyword, medidos nessa semana. Uma linha pode ter só um dos
--     dois (a medição Meta não cai sempre no mesmo dia da semana do Google).
--
-- Leitura (RLS): a mesma regra de acesso de feed_dia, public.membro_ativo_direto() (= tem_acesso: quem está com o
-- pagamento em atraso, bloqueado ou sem subscrição não lê nada). Quem está no teste grátis lê.
-- Escrita: nenhuma política. Só a service role (a rotina) escreve.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0036_trending.sql
-- Depois:   supabase db query --linked --file supabase/tests/rls_trending.sql   (tem de dar "RLS_TRENDING PASS")
-- Idempotente. Não altera nenhuma tabela existente.

create table if not exists public.trending_keywords (
  pais           text    not null check (pais ~ '^[A-Z]{2}$'),
  keyword        text    not null check (char_length(btrim(keyword)) > 0),
  keyword_en     text,
  nicho          text,
  d30            numeric,
  pico_mes       integer check (pico_mes between 1 and 12),
  related        text[]  not null default '{}',
  anuncios_meta  integer check (anuncios_meta >= 0),
  lojas_seguidas integer check (lojas_seguidas >= 0),
  colecoes       text[]  not null default '{}',
  atualizado_em  date,
  primary key (pais, keyword)
);
comment on table public.trending_keywords is 'Trending: keywords medidas pela rotina por país (Google Trends e anúncios Meta). Sem medição = valor vazio, nunca 0 inventado.';
comment on column public.trending_keywords.keyword is 'A keyword como é pesquisada no país (língua local).';
comment on column public.trending_keywords.keyword_en is 'Tradução em inglês, a que a app mostra na lista (vazia: a app mostra keyword).';
comment on column public.trending_keywords.nicho is 'Rótulo do nicho usado pela rotina: Roupa Feminina, Roupa Masculina ou House Decor.';
comment on column public.trending_keywords.d30 is 'Variação das pesquisas Google nos últimos 30 dias, em % (ex.: 42 = +42%).';
comment on column public.trending_keywords.pico_mes is 'Mês (1-12) em que as pesquisas costumam atingir o pico.';
comment on column public.trending_keywords.related is 'Pesquisas relacionadas a subir (Google Trends, "rising").';
comment on column public.trending_keywords.anuncios_meta is 'Anúncios Meta ativos (todos os anunciantes) que mencionam a keyword, na última medição.';
comment on column public.trending_keywords.lojas_seguidas is 'Quantas das lojas seguidas pela ProvenDrop (tabela lojas) anunciam com esta keyword.';
comment on column public.trending_keywords.colecoes is 'Links de coleções de lojas ligadas à keyword (a app só mostra as que estão em feed_dia).';

create table if not exists public.trending_series (
  pais          text    not null check (pais ~ '^[A-Z]{2}$'),
  keyword       text    not null,
  semana        date    not null,
  google        integer check (google between 0 and 100),
  anuncios_meta integer check (anuncios_meta >= 0),
  primary key (pais, keyword, semana)
);
comment on table public.trending_series is 'Trending: série semanal de cada keyword (índice Google 0-100, anúncios Meta). Qualquer dos dois pode vir vazio; semana sem medição = sem linha ou valor vazio, nunca 0 inventado.';

alter table public.trending_keywords enable row level security;
alter table public.trending_series   enable row level security;

revoke all on table public.trending_keywords, public.trending_series from anon, public;
revoke all on table public.trending_keywords, public.trending_series from authenticated;
grant select on table public.trending_keywords, public.trending_series to authenticated;
grant all    on table public.trending_keywords, public.trending_series to service_role;

drop policy if exists "trending keywords so para membros com acesso" on public.trending_keywords;
create policy "trending keywords so para membros com acesso" on public.trending_keywords
  for select to authenticated using (public.membro_ativo_direto());

drop policy if exists "trending series so para membros com acesso" on public.trending_series;
create policy "trending series so para membros com acesso" on public.trending_series
  for select to authenticated using (public.membro_ativo_direto());
