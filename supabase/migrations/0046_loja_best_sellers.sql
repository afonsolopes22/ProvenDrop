-- 0046 · Store research: best-sellers de cada loja (2026-12-12).
--
-- Página de cada loja (separador "Stores"): secção "Best-sellers" com o top 10 que a PRÓPRIA loja mostra quando o
-- catálogo é ordenado por mais vendidos. A rotina recolhe uma vez por semana por loja e envia com
-- `publicar_plataforma.py --lojas`: por loja, apaga todas as linhas do domínio e insere as novas (service role).
--
--   * loja_best_sellers: até 10 linhas por loja (pos 1 = o primeiro da loja). Só `dominio`, `pos`, `handle`, `novo` e
--     `visto_em` vêm sempre; as chaves sem valor não vêm (título, preço, moeda, foto, subida): ficam vazias, nunca
--     um 0 inventado.
--   * imagem_url: a mesma regra das fotos de `produtos` (o nosso bucket público "fotos", ficheiro com 32 hex, .jpg),
--     na pasta onde a rotina copia estas fotos: fotos/lojas/<domínio>/<32 hex>.jpg. Nunca o endereço da loja.
--   * novo: o produto não estava no top 10 da semana anterior. subiu: quantas posições subiu (só quando subiu).
--
-- Leitura (RLS): igual às outras tabelas da Store research (0032): public.membro_ativo_direto().
-- Escrita: nenhuma política. Só a service role (a rotina) escreve. anon e public sem acesso.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0046_loja_best_sellers.sql
-- Depois:   supabase db query --linked --file supabase/tests/rls_best_sellers.sql   (tem de dar "RLS_BEST_SELLERS PASS")
-- Idempotente. Não altera nenhuma tabela existente.

create table if not exists public.loja_best_sellers (
  dominio    text    not null check (dominio = lower(dominio) and dominio ~ '^[a-z0-9.-]+\.[a-z0-9-]+$')
                     references public.lojas (dominio) on delete cascade,
  pos        integer not null check (pos between 1 and 10),
  handle     text    not null,
  titulo     text,
  preco      numeric check (preco >= 0),
  moeda      text    check (moeda ~ '^[A-Z]{3}$'),
  imagem_url text    check (imagem_url ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/fotos/lojas/[a-z0-9.-]+/[0-9a-f]{32}\.jpg$'),
  novo       boolean not null default false,
  subiu      integer check (subiu > 0),
  visto_em   date    not null,
  primary key (dominio, pos)
);
comment on table public.loja_best_sellers is 'O top 10 que a própria loja mostra ao ordenar o catálogo por mais vendidos (pos 1 = o primeiro). Medição semanal; a rotina substitui a lista inteira da loja (apaga e insere).';
comment on column public.loja_best_sellers.handle is 'O handle do produto na loja: a página é https://<dominio>/products/<handle>.';
comment on column public.loja_best_sellers.imagem_url is 'A foto do produto, copiada pela rotina para o bucket público "fotos" (fotos/lojas/<domínio>/<32 hex>.jpg). Vazio: quadrado neutro na app.';
comment on column public.loja_best_sellers.novo is 'O produto não estava no top 10 da medição anterior.';
comment on column public.loja_best_sellers.subiu is 'Posições que subiu desde a medição anterior. Vazio: não subiu (ou não há medição anterior).';

alter table public.loja_best_sellers enable row level security;

revoke all on table public.loja_best_sellers from anon, public;
revoke all on table public.loja_best_sellers from authenticated;
grant select on table public.loja_best_sellers to authenticated;
grant all    on table public.loja_best_sellers to service_role;

drop policy if exists "best-sellers das lojas so para membros com acesso" on public.loja_best_sellers;
create policy "best-sellers das lojas so para membros com acesso" on public.loja_best_sellers
  for select to authenticated using (public.membro_ativo_direto());
