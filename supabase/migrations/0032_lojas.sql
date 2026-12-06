-- 0032 · Store research: lojas genéricas, medições por país e top coleções (2026-12-05).
--
-- Separador "Stores" da área de membros: o ranking, por país, das lojas genéricas verificadas pela ProvenDrop com
-- mais anúncios Meta ativos, e uma página por loja (descrição, gráfico de anúncios ativos, top coleções).
-- A rotina de pesquisa envia os dados com `publicar_plataforma.py --lojas base.json`.
--
--   * lojas: uma linha por loja genérica verificada (com o seu logo, quando a rotina o conseguiu copiar). Uma loja que passe a excluída (marca) é APAGADA pela rotina
--     (e, por arrasto, o seu histórico e as suas top coleções).
--   * loja_historico: uma linha por loja, dia e país medido. Qualquer dos dois valores pode vir vazio (os anúncios
--     Google são medidos uma vez por semana). Um dia sem medição não tem linha: nunca um 0 inventado.
--   * loja_top_colecoes: até 5 coleções por loja, por ordem de anúncios ativos (medição semanal).
--   * ranking_lojas(p_pais): o top 20 do último dia medido nesse país.
--
-- Leitura (RLS): a mesma regra de acesso de feed_dia, public.membro_ativo_direto() (= tem_acesso: quem está com o
-- pagamento em atraso, bloqueado ou sem subscrição não lê nada). Quem está no teste grátis lê.
-- Escrita: nenhuma política. Só a service role (a rotina) escreve.
-- ranking_lojas corre com as permissões de quem a chama (security invoker): nunca mostra mais do que as tabelas.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0032_lojas.sql
-- Depois:   supabase db query --linked --file supabase/tests/lojas_ranking.sql   (tem de dar "LOJAS_RANKING PASS")
--           supabase db query --linked --file supabase/tests/rls_lojas.sql       (tem de dar "RLS_LOJAS PASS")
-- Idempotente. Não altera nenhuma tabela existente.

create table if not exists public.lojas (
  dominio       text        primary key check (dominio = lower(dominio) and dominio ~ '^[a-z0-9.-]+\.[a-z0-9-]+$'),
  nichos        text[]      not null default '{}',
  meta_page_id  text        check (meta_page_id ~ '^[0-9]{5,20}$'),
  so_google     boolean     not null default false,
  descricao     text        check (char_length(descricao) <= 220),
  descricao_em  date,
  logo_url      text        check (logo_url ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/fotos/lojas/[a-z0-9.-]+-[0-9a-f]{32}\.(png|jpg|webp|ico)$'),
  atualizado_em timestamptz not null default now()
);
comment on table public.lojas is 'Lojas genéricas verificadas pela ProvenDrop (Store research). dominio sem "www." e em minúsculas. As lojas excluídas (marcas) são apagadas pela rotina.';
comment on column public.lojas.descricao is 'Uma ou duas frases em inglês, só factos comerciais (o que vende, preços, mercados, envio). Nunca nomes de pessoas, e-mails, telefones nem empresas.';
comment on column public.lojas.logo_url is 'O ícone da própria loja, copiado pela rotina para o bucket público "fotos" (fotos/lojas/<domínio>-<token>.<ext>). Vazio: a app mostra a inicial do domínio.';
comment on column public.lojas.so_google is 'A loja não tem anúncios Meta; só é medida no Google (semanal).';

create table if not exists public.loja_historico (
  dominio         text        not null references public.lojas (dominio) on delete cascade,
  dia             date        not null,
  pais            text        not null check (pais ~ '^[A-Z]{2}$'),
  anuncios_meta   integer     check (anuncios_meta >= 0),
  anuncios_google integer     check (anuncios_google >= 0),
  criado_em       timestamptz not null default now(),
  primary key (dominio, dia, pais)
);
comment on table public.loja_historico is 'Anúncios ativos de cada loja por dia e país, medidos pela rotina (Meta diário, Google semanal). Sem medição = sem linha ou valor vazio, nunca 0 inventado.';
create index if not exists loja_historico_pais_dia on public.loja_historico (pais, dia desc);

create table if not exists public.loja_top_colecoes (
  dominio      text     not null references public.lojas (dominio) on delete cascade,
  ordem        smallint not null check (ordem between 1 and 5),
  link_colecao text     not null,
  anuncios     integer  not null check (anuncios >= 0),
  desde        date,
  visto_em     date     not null,
  primary key (dominio, ordem)
);
comment on table public.loja_top_colecoes is 'As coleções de cada loja com mais anúncios ativos (até 5, ordem 1 = a que tem mais). Medição semanal; a rotina substitui a lista inteira da loja.';

alter table public.lojas             enable row level security;
alter table public.loja_historico    enable row level security;
alter table public.loja_top_colecoes enable row level security;

revoke all on table public.lojas, public.loja_historico, public.loja_top_colecoes from anon, public;
revoke all on table public.lojas, public.loja_historico, public.loja_top_colecoes from authenticated;
grant select on table public.lojas, public.loja_historico, public.loja_top_colecoes to authenticated;
grant all    on table public.lojas, public.loja_historico, public.loja_top_colecoes to service_role;

drop policy if exists "lojas so para membros com acesso" on public.lojas;
create policy "lojas so para membros com acesso" on public.lojas
  for select to authenticated using (public.membro_ativo_direto());

drop policy if exists "historico das lojas so para membros com acesso" on public.loja_historico;
create policy "historico das lojas so para membros com acesso" on public.loja_historico
  for select to authenticated using (public.membro_ativo_direto());

drop policy if exists "top colecoes das lojas so para membros com acesso" on public.loja_top_colecoes;
create policy "top colecoes das lojas so para membros com acesso" on public.loja_top_colecoes
  for select to authenticated using (public.membro_ativo_direto());

-- Top 20 de um país no último dia medido.
--   * dia: o dia mais recente com anúncios Meta medidos nesse país (sem nenhum: o dia mais recente com qualquer medição).
--   * entram as lojas com medição nesse dia e pelo menos 1 anúncio (Meta nesse dia, ou Google na última medição
--     semanal, até 13 dias antes). Uma loja sem medição no país não entra.
--   * ordem: anúncios Meta do dia (mais primeiro), depois anúncios Google, depois o domínio.
--   * variacao_7d: anúncios Meta do dia menos os da medição REAL mais próxima de 7 dias antes, entre 5 e 9 dias
--     (empate: a mais antiga, como em evolucao.js). Sem medição nessa janela: vazio. Nada é interpolado.
drop function if exists public.ranking_lojas(text);
create or replace function public.ranking_lojas(p_pais text)
returns table (
  posicao integer, dominio text, anuncios_meta integer, variacao_7d integer, anuncios_google integer,
  nichos text[], meta_page_id text, top_colecao text, top_colecao_anuncios integer, dia date, logo_url text
)
language sql stable security invoker set search_path = public as $$
  with alvo as (
    select upper(trim(p_pais)) as pais
  ), ultimo as (
    select coalesce(
      (select max(h.dia) from public.loja_historico h, alvo where h.pais = alvo.pais and h.anuncios_meta is not null),
      (select max(h.dia) from public.loja_historico h, alvo where h.pais = alvo.pais and h.anuncios_google is not null)) as dia
  ), meta as (
    select h.dominio, h.anuncios_meta
      from public.loja_historico h, alvo, ultimo
     where h.pais = alvo.pais and h.dia = ultimo.dia and h.anuncios_meta is not null
  ), google as (
    select distinct on (h.dominio) h.dominio, h.anuncios_google
      from public.loja_historico h, alvo, ultimo
     where h.pais = alvo.pais and h.anuncios_google is not null and h.dia between ultimo.dia - 13 and ultimo.dia
     order by h.dominio, h.dia desc
  ), medidas as (
    select coalesce(m.dominio, g.dominio) as dominio, m.anuncios_meta, g.anuncios_google
      from meta m full join google g on g.dominio = m.dominio
     where coalesce(m.anuncios_meta, 0) > 0 or coalesce(g.anuncios_google, 0) > 0
  )
  select (row_number() over (order by coalesce(x.anuncios_meta, 0) desc, coalesce(x.anuncios_google, 0) desc, x.dominio))::integer,
         x.dominio, x.anuncios_meta,
         x.anuncios_meta - (select r.anuncios_meta from public.loja_historico r, alvo, ultimo
                             where r.dominio = x.dominio and r.pais = alvo.pais and r.anuncios_meta is not null
                               and r.dia between ultimo.dia - 9 and ultimo.dia - 5
                             order by abs((ultimo.dia - r.dia) - 7), r.dia
                             limit 1),
         x.anuncios_google, l.nichos, l.meta_page_id, t.link_colecao, t.anuncios, (select u.dia from ultimo u), l.logo_url
    from medidas x
    join public.lojas l on l.dominio = x.dominio
    left join public.loja_top_colecoes t on t.dominio = x.dominio and t.ordem = 1
   order by 1
   limit 20;
$$;
comment on function public.ranking_lojas(text) is 'Store research: top 20 de um país no último dia medido (anúncios Meta, variação vs a medição real de há ~7 dias, Google semanal, nichos, top coleção). Corre com as permissões de quem chama.';
revoke all on function public.ranking_lojas(text) from public, anon;
grant execute on function public.ranking_lojas(text) to authenticated, service_role;
