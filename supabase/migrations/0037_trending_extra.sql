-- 0037 · Trending: volume mensal e próximo pico de cada keyword (2026-12-06).
--
-- Três colunas novas em trending_keywords, para a aba "Trending" da área de membros:
--   * volume_mensal: pesquisas Google por mês (Google Ads, medição mensal). A app mostra "~12k searches/month" na
--     linha de factos; vazio = não mostra nada.
--   * proximo_pico: a semana em que a keyword costuma ter o pico, quando cai nas próximas 8 semanas (vazio nos
--     outros casos). A app lista as próximas, por esta data, na secção "Coming up".
--   * subida_esperada: % de subida esperada até esse pico, pelo que aconteceu no ano anterior ("+40% vs now").
-- Qualquer uma pode vir vazia: sem medição = vazio, nunca 0 inventado.
--
-- Leitura (RLS): não muda. As políticas da 0036 são por linha e cobrem as colunas novas; o grant select a
-- authenticated é da tabela inteira. supabase/tests/rls_trending.sql continua válido (insere com colunas explícitas).
--
-- Aplicar (depois da 0036, e ANTES de publicar a app que lê estas colunas):
--           supabase db query --linked --file supabase/migrations/0037_trending_extra.sql
-- Depois:   supabase db query --linked --file supabase/tests/rls_trending.sql   (tem de dar "RLS_TRENDING PASS")
-- Idempotente. Só acrescenta colunas que podem ficar vazias.

alter table public.trending_keywords add column if not exists volume_mensal   integer check (volume_mensal >= 0);
alter table public.trending_keywords add column if not exists proximo_pico    date;
alter table public.trending_keywords add column if not exists subida_esperada numeric;

comment on column public.trending_keywords.volume_mensal is 'Pesquisas Google por mês (Google Ads), medição mensal. Vazio = sem medição.';
comment on column public.trending_keywords.proximo_pico is 'Semana em que a keyword costuma ter o pico, quando cai nas próximas 8 semanas (senão vazio). A app mostra-a em "Coming up".';
comment on column public.trending_keywords.subida_esperada is 'Subida esperada das pesquisas até ao próximo pico, em %, pelo ano anterior.';
