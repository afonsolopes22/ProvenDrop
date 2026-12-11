-- 0042 · Stores: distinguir as lojas que estão a escalar das que só testam (2026-12-07; passos_extra BI).
--
-- O ranking do separador "Stores" ordenava pelo n.º de anúncios Meta ativos. Isso punha no topo lojas que testam
-- centenas de anúncios a 1 € (anúncio principal com ~2 000 visualizações). A rotina da noite passa a medir, por loja:
--   * loja_historico (por dia e país): anuncios_maduros (anúncios ativos com início há 14 dias ou mais) e
--     pct_novos_7d (% dos ativos que começaram há menos de 7 dias);
--   * lojas: alcance_top (soma do alcance na UE dos 2-3 anúncios principais), alcance_top_n ("N de M": quantos
--     anúncios foram medidos), alcance_top_pais (o país da UE onde foi medido), alcance_em (o dia) e qualidade
--     ("proven" | "testing" | "unknown", calculada pela rotina).
-- Tudo o que não foi medido fica vazio: nunca um 0 inventado. Um 0 medido (0 anúncios maduros, 0 % novos) é um 0.
-- Um alcance de 0 não existe (a Meta não publica alcance 0): não medido = vazio.
--
-- ranking_lojas(p_pais) passa a ordenar pelos anúncios maduros (mais primeiro; as lojas sem essa medição vêm depois,
-- pelos anúncios ativos, como antes) e devolve também anuncios_maduros, pct_novos_7d, qualidade e o alcance.
-- Passa também a aceitar p_limite (20 por omissão, como sempre; no máximo 40): a área de membros pede 40, esconde as
-- lojas "testing" e mostra as 20 primeiras das que sobram. Quem chama só com o país (a app antiga) recebe 20, como antes.
-- A REGRA da qualidade não está aqui: vive num só sítio, /qualidade.js (com testes), e a área de membros só a usa
-- quando lojas.qualidade está vazia. Aqui a qualidade é devolvida tal como a rotina a gravou.
--
-- Leitura e escrita: iguais às da 0032 (membros com acesso leem; só a service role escreve). As colunas novas ficam
-- cobertas pelo GRANT de tabela e pelas políticas que já existem.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0042_lojas_qualidade.sql
-- Depois:   supabase db query --linked --file supabase/tests/lojas_qualidade.sql   (tem de dar "LOJAS_QUALIDADE PASS")
--           supabase db query --linked --file supabase/tests/lojas_ranking.sql     (continua a dar "LOJAS_RANKING PASS")
--           supabase db query --linked --file supabase/tests/rls_lojas.sql         (continua a dar "RLS_LOJAS PASS")
-- Idempotente. Só acrescenta colunas (vazias) e recria ranking_lojas: nenhum dado existente muda.
-- ORDEM: aplicar ANTES de publicar a app (a página da loja pede as colunas novas pelo nome).

alter table public.loja_historico
  add column if not exists anuncios_maduros integer check (anuncios_maduros >= 0),
  add column if not exists pct_novos_7d     numeric check (pct_novos_7d >= 0 and pct_novos_7d <= 100);
comment on column public.loja_historico.anuncios_maduros is 'Anúncios Meta ativos nesse dia e país com início há 14 dias ou mais (extrapolado da amostra da rotina). Vazio = não medido, nunca 0 inventado.';
comment on column public.loja_historico.pct_novos_7d is '% dos anúncios Meta ativos nesse dia e país que começaram há menos de 7 dias (0 a 100). Vazio = não medido.';

alter table public.lojas
  add column if not exists alcance_top      integer check (alcance_top > 0),
  add column if not exists alcance_top_n    text    check (alcance_top_n ~ '^[0-9]{1,4} de [0-9]{1,5}$'),
  add column if not exists alcance_top_pais text    check (alcance_top_pais ~ '^[A-Z]{2}$'),
  add column if not exists alcance_em       date,
  add column if not exists qualidade        text    check (qualidade in ('proven', 'testing', 'unknown'));
comment on column public.lojas.alcance_top is 'Soma do alcance na UE dos 2-3 anúncios principais da loja (medição semanal, só países da UE). Vazio = não medido ou fora da UE; nunca 0.';
comment on column public.lojas.alcance_top_n is 'Quantos anúncios entraram em alcance_top, como a rotina escreve: "N de M". A área de membros mostra "N of M ads".';
comment on column public.lojas.alcance_top_pais is 'País da UE onde alcance_top foi medido (DE, FR, IT, ES ou DK).';
comment on column public.lojas.alcance_em is 'Dia em que alcance_top foi medido.';
comment on column public.lojas.qualidade is 'proven (a escalar) | testing (muitos anúncios novos com pouco alcance) | unknown, calculada pela rotina. Vazia: a área de membros calcula-a com a mesma regra (/qualidade.js).';

-- Top de um país no último dia medido (como na 0032), agora por anúncios maduros: 20 lojas por omissão, até 40 a pedido.
--   * dia, lojas que entram, variacao_7d e Google: iguais aos da 0032.
--   * ordem: anúncios maduros do dia (mais primeiro; sem medição depois de todas as medidas, e o valor vem vazio),
--     depois anúncios Meta, depois anúncios Google, depois o domínio.
--   * p_limite: quantas lojas devolver (vazio = 20; menos de 1 = 1; mais de 40 = 40).
-- O tipo devolvido e os argumentos mudam: a função tem de ser apagada e criada de novo, e as permissões repostas.
drop function if exists public.ranking_lojas(text);
drop function if exists public.ranking_lojas(text, integer);
create or replace function public.ranking_lojas(p_pais text, p_limite integer default 20)
returns table (
  posicao integer, dominio text, anuncios_meta integer, variacao_7d integer, anuncios_google integer,
  nichos text[], meta_page_id text, top_colecao text, top_colecao_anuncios integer, dia date, logo_url text,
  anuncios_maduros integer, pct_novos_7d numeric, qualidade text,
  alcance_top integer, alcance_top_n text, alcance_top_pais text, alcance_em date
)
language sql stable security invoker set search_path = public as $$
  with alvo as (
    select upper(trim(p_pais)) as pais
  ), ultimo as (
    select coalesce(
      (select max(h.dia) from public.loja_historico h, alvo where h.pais = alvo.pais and h.anuncios_meta is not null),
      (select max(h.dia) from public.loja_historico h, alvo where h.pais = alvo.pais and h.anuncios_google is not null)) as dia
  ), meta as (
    select h.dominio, h.anuncios_meta, h.anuncios_maduros, h.pct_novos_7d
      from public.loja_historico h, alvo, ultimo
     where h.pais = alvo.pais and h.dia = ultimo.dia and h.anuncios_meta is not null
  ), google as (
    select distinct on (h.dominio) h.dominio, h.anuncios_google
      from public.loja_historico h, alvo, ultimo
     where h.pais = alvo.pais and h.anuncios_google is not null and h.dia between ultimo.dia - 13 and ultimo.dia
     order by h.dominio, h.dia desc
  ), medidas as (
    select coalesce(m.dominio, g.dominio) as dominio, m.anuncios_meta, g.anuncios_google, m.anuncios_maduros, m.pct_novos_7d
      from meta m full join google g on g.dominio = m.dominio
     where coalesce(m.anuncios_meta, 0) > 0 or coalesce(g.anuncios_google, 0) > 0
  )
  select (row_number() over (order by x.anuncios_maduros desc nulls last, coalesce(x.anuncios_meta, 0) desc,
                                      coalesce(x.anuncios_google, 0) desc, x.dominio))::integer,
         x.dominio, x.anuncios_meta,
         x.anuncios_meta - (select r.anuncios_meta from public.loja_historico r, alvo, ultimo
                             where r.dominio = x.dominio and r.pais = alvo.pais and r.anuncios_meta is not null
                               and r.dia between ultimo.dia - 9 and ultimo.dia - 5
                             order by abs((ultimo.dia - r.dia) - 7), r.dia
                             limit 1),
         x.anuncios_google, l.nichos, l.meta_page_id, t.link_colecao, t.anuncios, (select u.dia from ultimo u), l.logo_url,
         x.anuncios_maduros, x.pct_novos_7d, l.qualidade, l.alcance_top, l.alcance_top_n, l.alcance_top_pais, l.alcance_em
    from medidas x
    join public.lojas l on l.dominio = x.dominio
    left join public.loja_top_colecoes t on t.dominio = x.dominio and t.ordem = 1
   order by 1
   limit least(greatest(coalesce(p_limite, 20), 1), 40);
$$;
comment on function public.ranking_lojas(text, integer) is 'Store research: top de um país (20 lojas por omissão, até 40 com p_limite) no último dia medido, por anúncios maduros (14 dias ou mais) e depois por anúncios Meta ativos; devolve também a variação a ~7 dias, Google semanal, nichos, top coleção, % de anúncios novos, qualidade e alcance dos anúncios principais. Corre com as permissões de quem chama.';
revoke all on function public.ranking_lojas(text, integer) from public, anon;
grant execute on function public.ranking_lojas(text, integer) to authenticated, service_role;
