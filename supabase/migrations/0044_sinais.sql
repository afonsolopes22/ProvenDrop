-- 0044 · Sinais das coleções (2026-12-12).
--
-- Cada coleção ganha até 3 selos novos, AO LADO do selo de tendência (selo.js, que fica como está): "Dropping fast",
-- "Expanding: DE, IT" e "Competition: Medium", mais a linha "Next market to test". A rotina da noite calcula-os e
-- grava-os aqui; a área de membros só os lê (/sinais.js) e o e-mail diário usa as linhas com alertar = true para a
-- secção "Alerts on your saved collections" (só das coleções que o membro guardou, 0041).
--
--   * colecao_sinais: uma linha por coleção, dia e tipo.
--       link_colecao  o texto EXATAMENTE igual a feed_dia.link_colecao (junta-se por igualdade, como o histórico)
--       dia           o dia (Lisboa) em que a rotina calculou o sinal
--       tipo          queda | parou | expansao | proximo_mercado | concorrencia
--       detalhe       o que a rotina mediu, por tipo:
--                       queda            {"de": 28, "para": 17, "dias": 3}
--                       parou            {"desde": "2026-12-10"}
--                       expansao         {"paises": ["DE","IT"], "proximo": "ES" | null}
--                       proximo_mercado  {"pais": "ES"}
--                       concorrencia     {"lojas": 6, "nivel": "low"|"medium"|"high", "variacao": 2 | null, "pais": "FR"}
--       novo          a rotina marca o sinal que não existia no dia anterior (informativo)
--       alertar       true = entra no e-mail do dia seguinte; a rotina garante 1 vez em 7 dias por (coleção, tipo)
--     O que não foi medido não tem linha: nunca um 0 inventado.
--
-- A rotina (service role) faz upsert com on_conflict=link_colecao,dia,tipo (chaves sem valor não vão: novo e detalhe
-- podem faltar, alertar e criado_em têm valor por omissão), lê ?select=link_colecao,tipo&dia=eq.<dia> e apaga por
-- dia+tipo+link os sinais que deixaram de existir nesse dia.
-- A área de membros mostra só as linhas do ÚLTIMO dia da tabela, e nada se esse dia tiver mais de 2 dias.
--
-- RLS: leitura só para membros com acesso, public.membro_ativo_direto() (= tem_acesso; quem está em atraso ou
-- bloqueado não lê), como nas outras tabelas da área de membros. Escrita: nenhuma política; só a service role.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0044_sinais.sql
-- Testar:   supabase db query --linked --file supabase/tests/rls_sinais.sql   (tem de dar "RLS_SINAIS PASS")
-- Idempotente. Não altera nenhuma tabela existente. Reverter: drop table public.colecao_sinais;
-- ORDEM: a tabela pode existir antes da app nova; a app e o e-mail aguentam a tabela vazia ou em falta.

create table if not exists public.colecao_sinais (
  link_colecao text        not null check (link_colecao ~ '^https?://'),
  dia          date        not null,
  tipo         text        not null check (tipo in ('queda', 'parou', 'expansao', 'proximo_mercado', 'concorrencia')),
  detalhe      jsonb       null,
  novo         boolean     null,
  alertar      boolean     not null default false,
  criado_em    timestamptz not null default now(),
  primary key (link_colecao, dia, tipo)
);
comment on table public.colecao_sinais is 'Sinais das coleções calculados todas as noites pela rotina (queda, parou, expansao, proximo_mercado, concorrencia). Uma linha por coleção, dia e tipo; link_colecao = feed_dia.link_colecao.';
comment on column public.colecao_sinais.detalhe is 'O que a rotina mediu, por tipo (ver 0044_sinais.sql). O que não foi medido não vem: nunca um 0 inventado.';
comment on column public.colecao_sinais.alertar is 'true = entra na secção "Alerts on your saved collections" do e-mail do dia seguinte. A rotina garante 1 vez em 7 dias por (coleção, tipo).';

create index if not exists colecao_sinais_dia_idx on public.colecao_sinais (dia);
create index if not exists colecao_sinais_link_dia_idx on public.colecao_sinais (link_colecao, dia desc);

alter table public.colecao_sinais enable row level security;

revoke all on table public.colecao_sinais from anon, public;
revoke all on table public.colecao_sinais from authenticated;
grant select on table public.colecao_sinais to authenticated;
grant all    on table public.colecao_sinais to service_role;

drop policy if exists "sinais so para membros com acesso" on public.colecao_sinais;
create policy "sinais so para membros com acesso" on public.colecao_sinais
  for select to authenticated
  using (public.membro_ativo_direto());
