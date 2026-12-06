-- 0035 · Winning ads de cada coleção (2026-12-06).
--
-- A rotina de pesquisa regista, na nota de cada coleção, os 3 anúncios Meta ATIVOS que correm há mais tempo
-- (passos_extra BC) e o publicar_plataforma.py envia-os para aqui. A área de membros mostra-os no separador
-- "Winning ads" da página da coleção: formato, há quantos dias corre, alcance (ou "reach n/a"), o gancho e a oferta
-- DESCRITOS POR NÓS em inglês, e um link para o anúncio na Ad Library da Meta.
-- Nunca se guarda o criativo da outra loja (imagem, vídeo ou texto copiado): só a nossa descrição e o id do anúncio.
--
--   * Uma linha por coleção, com a lista inteira em `ads` (até 3 objetos, mais antigo primeiro):
--       {"id": "<só algarismos>", "formato": "video" | "image" | "carousel" | null, "inicio": "AAAA-MM-DD",
--        "alcance_eu": <número> | null, "gancho": "<inglês, até 80>" | null, "oferta": "<inglês, até 60>" | null,
--        "visto_em": "AAAA-MM-DD"}
--     Sem formato ou sem gancho a página esconde esse texto (a rotina preenche sempre os dois: passos_extra BE.5).
--     O upsert por link_colecao substitui a versão anterior de uma só vez (nunca ficam restos da lista antiga).
--     alcance_eu null = fora da UE ou não medido (nunca 0). Lista vazia = coleção sem anúncios Meta (só Google).
--   * visto_em: o dia mais recente em que a rotina viu estes anúncios ("As of <dia>").
--
-- link_colecao é o texto EXATAMENTE igual a feed_dia.link_colecao (a rotina garante-o): junta-se por igualdade.
--
-- Leitura (RLS): a mesma regra de feed_dia, como em colecao_historico (0027). Quem tem acesso à área de membros
-- lê; quem está no teste grátis só lê as coleções que estão na lista mais recente. A subconsulta a feed_dia corre
-- com as permissões de quem pede, por isso nunca mostra mais do que feed_dia já mostra.
-- Escrita: nenhuma política. Só a service role (a rotina) escreve.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0035_colecao_winning_ads.sql
-- Idempotente. Não altera nenhuma tabela existente.
-- (0034 fica livre para o PR "Markets: coluna Demand", que ainda traz o número 0033 já usado no main.)

create table if not exists public.colecao_winning_ads (
  link_colecao  text        primary key,
  ads           jsonb       not null default '[]'::jsonb,
  visto_em      date,
  atualizado_em timestamptz not null default now(),
  constraint colecao_winning_ads_lista check (jsonb_typeof(ads) = 'array' and jsonb_array_length(ads) <= 3)
);
comment on table public.colecao_winning_ads is 'Os até 3 anúncios Meta ativos há mais tempo de cada coleção, descritos pela rotina (nunca o criativo da loja). Uma linha por coleção; link_colecao = feed_dia.link_colecao.';
comment on column public.colecao_winning_ads.ads is 'Lista (mais antigo primeiro) de {id, formato, inicio, alcance_eu, gancho, oferta, visto_em}. alcance_eu null = não medido (nunca 0).';
comment on column public.colecao_winning_ads.visto_em is 'Dia mais recente em que a rotina viu estes anúncios.';

alter table public.colecao_winning_ads enable row level security;

revoke all on table public.colecao_winning_ads from anon, public;
revoke all on table public.colecao_winning_ads from authenticated;
grant select on table public.colecao_winning_ads to authenticated;
grant all on table public.colecao_winning_ads to service_role;

drop policy if exists "winning ads so para membros direto ativos" on public.colecao_winning_ads;
create policy "winning ads so para membros direto ativos" on public.colecao_winning_ads
  for select to authenticated
  using (
    public.membro_ativo_direto()
    and (
      not public.membro_em_teste()
      or exists (select 1 from public.feed_dia f
                 where f.link_colecao = colecao_winning_ads.link_colecao and f.dia = public.ultimo_dia_feed())
    )
  );
