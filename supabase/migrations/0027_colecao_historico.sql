-- 0027 · Histórico diário dos anúncios de cada coleção (2026-12-03).
--
-- A rotina de pesquisa passa a medir TODAS as coleções da plataforma todos os dias e a guardar o resultado aqui.
-- A área de membros usa-o no gráfico "Active ads over time" da página da coleção (separadores Ads e Reach, um ponto
-- por medição) e na seta de tendência da Library (evolucao.js).
--
--   * colecao_historico: uma linha por coleção e por dia medido. Qualquer dos três valores pode vir vazio (o alcance
--     e os anúncios Google são medidos uma vez por semana; alcance 0 nunca é guardado como valor).
--   * colecao_terminada: coleções que deixaram de anunciar e desde quando. A rotina apaga a linha se a coleção
--     voltar a anunciar.
--
-- link_colecao é o texto EXATAMENTE igual a feed_dia.link_colecao (a rotina garante-o): junta-se por igualdade.
--
-- Leitura (RLS): a mesma regra de feed_dia. Quem tem acesso à área de membros lê; quem está no teste grátis só lê
-- as coleções que estão na lista mais recente (as únicas que o teste deixa abrir). A subconsulta a feed_dia corre
-- com as permissões de quem pede, por isso nunca mostra mais do que feed_dia já mostra.
-- Escrita: nenhuma política. Só a service role (a rotina) escreve.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0027_colecao_historico.sql
-- Idempotente. Não altera nenhuma tabela existente.

create table if not exists public.colecao_historico (
  link_colecao    text        not null,
  dia             date        not null,
  anuncios_meta   integer,
  anuncios_google integer,
  alcance_eu      numeric,
  fonte           text,
  criado_em       timestamptz not null default now(),
  primary key (link_colecao, dia)
);
comment on table public.colecao_historico is 'Medição diária de cada coleção feita pela rotina: anúncios Meta, anúncios Google e alcance na UE. Uma linha por coleção e dia. link_colecao = feed_dia.link_colecao.';
comment on column public.colecao_historico.alcance_eu is 'Alcance dos anúncios Meta na UE nesse dia. Vazio = não medido ou não publicado (nunca 0).';
comment on column public.colecao_historico.fonte is 'De onde veio a medição (uso interno da rotina).';

create table if not exists public.colecao_terminada (
  link_colecao text primary key,
  terminada_em date not null
);
comment on table public.colecao_terminada is 'Coleções que deixaram de anunciar e o dia em que isso foi confirmado. A rotina apaga a linha se a coleção voltar a anunciar.';

alter table public.colecao_historico enable row level security;
alter table public.colecao_terminada enable row level security;

revoke all on table public.colecao_historico from anon, public;
revoke all on table public.colecao_terminada from anon, public;
revoke all on table public.colecao_historico from authenticated;
revoke all on table public.colecao_terminada from authenticated;
grant select on table public.colecao_historico to authenticated;
grant select on table public.colecao_terminada to authenticated;
grant all on table public.colecao_historico to service_role;
grant all on table public.colecao_terminada to service_role;

drop policy if exists "historico so para membros direto ativos" on public.colecao_historico;
create policy "historico so para membros direto ativos" on public.colecao_historico
  for select to authenticated
  using (
    public.membro_ativo_direto()
    and (
      not public.membro_em_teste()
      or exists (select 1 from public.feed_dia f
                 where f.link_colecao = colecao_historico.link_colecao and f.dia = public.ultimo_dia_feed())
    )
  );

drop policy if exists "terminadas so para membros direto ativos" on public.colecao_terminada;
create policy "terminadas so para membros direto ativos" on public.colecao_terminada
  for select to authenticated
  using (
    public.membro_ativo_direto()
    and (
      not public.membro_em_teste()
      or exists (select 1 from public.feed_dia f
                 where f.link_colecao = colecao_terminada.link_colecao and f.dia = public.ultimo_dia_feed())
    )
  );
