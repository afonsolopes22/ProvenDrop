-- Teste da 0042 (Stores: lojas a escalar vs lojas a testar): ordem do ranking pelos anúncios maduros e colunas novas.
--   1. ranking_lojas ordena por anuncios_maduros (mais primeiro), depois por anuncios_meta: uma loja com 200 anúncios
--      ativos mas 5 maduros fica ABAIXO de uma com 40 ativos e 30 maduros;
--   2. uma loja sem anuncios_maduros medidos fica depois das medidas (por anúncios ativos, como antes) e o valor vem
--      vazio, nunca 0; um 0 medido vem como 0;
--   3. o ranking devolve anuncios_maduros, pct_novos_7d, qualidade e o alcance dos anúncios principais tal como estão
--      nas tabelas (a regra da qualidade vive em /qualidade.js, não aqui);
--   4. as colunas novas recusam valores impossíveis (qualidade fora dos 3, percentagem fora de 0-100, negativos,
--      alcance 0, país que não são 2 maiúsculas, "N de M" mal escrito);
--   5. anónimos continuam sem executar a função; a função continua a não ser security definer;
--   6. o ranking devolve 20 lojas se nada for pedido e até 40 quando a área de membros as pede (p_limite): ela esconde
--      as lojas "testing" e mostra as 20 primeiras das que sobram.
--
-- Correr (só depois de a 0042 estar aplicada):  supabase db query --linked --file supabase/tests/lojas_qualidade.sql
-- Usa lojas inventadas (zz-teste-*.example) num país que não existe (ZZ) e ACABA SEMPRE NUM ERRO de propósito
-- ("LOJAS_QUALIDADE PASS …" ou "LOJAS_QUALIDADE FAIL …"): o erro desfaz tudo, nada fica na base de dados.

do $$
declare
  d date := date '2030-01-20';
  r jsonb; esperado jsonb; ok boolean; recusados int := 0; s text; lim int[];
begin
  insert into public.lojas (dominio, alcance_top, alcance_top_n, alcance_top_pais, alcance_em, qualidade) values
    ('zz-teste-a.example', 2000,   '3 de 3', 'DE', d - 2, 'testing'),   -- 200 ativos, 5 maduros
    ('zz-teste-b.example', 120000, '2 de 3', 'FR', d - 1, 'proven'),    -- 40 ativos, 30 maduros
    ('zz-teste-c.example', null,   null,     null, null,  null),        -- 90 ativos, maduros por medir
    ('zz-teste-d.example', null,   null,     null, null,  'unknown'),   -- 70 ativos, 0 maduros (medido)
    ('zz-teste-e.example', null,   null,     null, null,  null),        -- 10 ativos, 30 maduros (empate com b: menos ativos)
    ('zz-teste-f.example', null,   null,     null, null,  null);        -- 300 ativos, maduros por medir
  insert into public.loja_historico (dominio, dia, pais, anuncios_meta, anuncios_maduros, pct_novos_7d) values
    ('zz-teste-a.example', d, 'ZZ', 200, 5,    85.5),
    ('zz-teste-b.example', d, 'ZZ', 40,  30,   10),
    ('zz-teste-c.example', d, 'ZZ', 90,  null, null),
    ('zz-teste-d.example', d, 'ZZ', 70,  0,    0),
    ('zz-teste-e.example', d, 'ZZ', 10,  30,   null),
    ('zz-teste-f.example', d, 'ZZ', 300, null, 40),
    ('zz-teste-a.example', d - 1, 'ZZ', 190, 99, 1);                     -- outro dia: não conta para a ordem

  select coalesce(jsonb_agg(jsonb_build_array(x.posicao, x.dominio, x.anuncios_meta, x.anuncios_maduros, x.pct_novos_7d, x.qualidade,
                                              x.alcance_top, x.alcance_top_n, x.alcance_top_pais, x.alcance_em) order by x.posicao), '[]'::jsonb)
    into r from public.ranking_lojas('ZZ') x;
  esperado := jsonb_build_array(
    jsonb_build_array(1, 'zz-teste-b.example', 40,  30,   10,   'proven',  120000, '2 de 3', 'FR', d - 1),
    jsonb_build_array(2, 'zz-teste-e.example', 10,  30,   null, null,      null,   null,     null, null),
    jsonb_build_array(3, 'zz-teste-a.example', 200, 5,    85.5, 'testing', 2000,   '3 de 3', 'DE', d - 2),
    jsonb_build_array(4, 'zz-teste-d.example', 70,  0,    0,    'unknown', null,   null,     null, null),
    jsonb_build_array(5, 'zz-teste-f.example', 300, null, 40,   null,      null,   null,     null, null),
    jsonb_build_array(6, 'zz-teste-c.example', 90,  null, null, null,      null,   null,     null, null));
  ok := r = esperado;

  -- valores impossíveis: cada um tem de ser recusado pela sua regra
  foreach s in array array[
    $q$update public.lojas set qualidade = 'a testar' where dominio = 'zz-teste-a.example'$q$,
    $q$update public.lojas set qualidade = 'Proven' where dominio = 'zz-teste-a.example'$q$,
    $q$update public.lojas set alcance_top = 0 where dominio = 'zz-teste-a.example'$q$,
    $q$update public.lojas set alcance_top = -5 where dominio = 'zz-teste-a.example'$q$,
    $q$update public.lojas set alcance_top_pais = 'de' where dominio = 'zz-teste-a.example'$q$,
    $q$update public.lojas set alcance_top_pais = 'DEU' where dominio = 'zz-teste-a.example'$q$,
    $q$update public.lojas set alcance_top_n = '3 of 3' where dominio = 'zz-teste-a.example'$q$,
    $q$update public.lojas set alcance_top_n = 'três' where dominio = 'zz-teste-a.example'$q$,
    $q$update public.loja_historico set anuncios_maduros = -1 where dominio = 'zz-teste-a.example'$q$,
    $q$update public.loja_historico set pct_novos_7d = 100.1 where dominio = 'zz-teste-a.example'$q$,
    $q$update public.loja_historico set pct_novos_7d = -0.1 where dominio = 'zz-teste-a.example'$q$
  ] loop
    begin
      execute s;
    exception when check_violation then recusados := recusados + 1;
    end;
  end loop;
  ok := ok and recusados = 11;

  ok := ok and not has_function_privilege('anon', 'public.ranking_lojas(text, integer)', 'execute')
           and has_function_privilege('authenticated', 'public.ranking_lojas(text, integer)', 'execute')
           and has_function_privilege('service_role', 'public.ranking_lojas(text, integer)', 'execute')
           and not (select prosecdef from pg_proc where oid = 'public.ranking_lojas(text, integer)'::regprocedure);

  -- limite: 45 lojas medidas num país; 20 por omissão (como sempre), até 40 a pedido, nunca mais de 40 nem menos de 1
  insert into public.lojas (dominio) select 'zz-lim-' || i || '.example' from generate_series(1, 45) i;
  insert into public.loja_historico (dominio, dia, pais, anuncios_meta, anuncios_maduros)
    select 'zz-lim-' || i || '.example', d, 'ZW', 500 - i, 100 - i from generate_series(1, 45) i;
  lim := array[(select count(*) from public.ranking_lojas('ZW')), (select count(*) from public.ranking_lojas('ZW', 40)),
               (select count(*) from public.ranking_lojas('ZW', 100)), (select count(*) from public.ranking_lojas('ZW', null)),
               (select count(*) from public.ranking_lojas('ZW', 0)), (select count(*) from public.ranking_lojas('ZW', 25)),
               (select max(x.posicao) from public.ranking_lojas('ZW', 40) x),
               (select count(*) from public.ranking_lojas('ZW', 40) x where x.dominio = 'zz-lim-' || x.posicao || '.example')];
  ok := ok and lim = array[20, 40, 40, 20, 1, 25, 40, 40];

  raise exception 'LOJAS_QUALIDADE % recusados=% limites=% zz=%', case when ok then 'PASS' else 'FAIL' end, recusados, lim, r;
end $$;
