-- Teste de ranking_lojas (0032): ordem, variação a 7 dias, Google semanal, top coleção e limite de 20.
--   1. ordena pelos anúncios Meta do último dia medido no país; a loja só-Google entra depois, com a coluna Google;
--   2. a variação usa a medição REAL mais próxima de 7 dias antes (5 a 9 dias; empate: a mais antiga) e fica vazia
--      quando não há nenhuma nessa janela;
--   3. uma loja sem medição no país, sem medição no último dia ou com 0 anúncios não entra;
--   4. no máximo 20 lojas; anónimos não executam a função; a função não é security definer.
--
-- Correr (só depois de a 0032 estar aplicada):  supabase db query --linked --file supabase/tests/lojas_ranking.sql
-- Usa lojas inventadas (zz-teste-*.example) em países que não existem (ZZ, ZY) e ACABA SEMPRE NUM ERRO de propósito
-- ("LOJAS_RANKING PASS …" ou "LOJAS_RANKING FAIL …"): o erro desfaz tudo, nada fica na base de dados.

do $$
declare
  d date := date '2030-01-20';
  r jsonb; esperado jsonb; n int; pos int[]; ok boolean; i int;
begin
  insert into public.lojas (dominio, nichos, meta_page_id, so_google) values
    ('zz-teste-a.example', '{"Roupa Feminina"}', '111111111111', false),
    ('zz-teste-b.example', '{"House Decor"}', null, false),
    ('zz-teste-c.example', '{}', null, false),
    ('zz-teste-d.example', '{}', null, false),
    ('zz-teste-e.example', '{}', null, false),
    ('zz-teste-g.example', '{}', null, false),
    ('zz-teste-h.example', '{}', null, true);
  insert into public.loja_top_colecoes (dominio, ordem, link_colecao, anuncios, visto_em) values
    ('zz-teste-a.example', 1, 'https://zz-teste-a.example/collections/um', 31, d),
    ('zz-teste-a.example', 2, 'https://zz-teste-a.example/collections/dois', 9, d);
  insert into public.loja_historico (dominio, dia, pais, anuncios_meta, anuncios_google) values
    ('zz-teste-a.example', d,      'ZZ', 50, null), ('zz-teste-a.example', d - 7,  'ZZ', 40, null),
    ('zz-teste-a.example', d - 10, 'ZZ', null, 7),  ('zz-teste-a.example', d - 20, 'ZZ', null, 99),
    ('zz-teste-b.example', d,      'ZZ', 30, null), ('zz-teste-b.example', d - 6,  'ZZ', 35, null), ('zz-teste-b.example', d - 8, 'ZZ', 20, null),
    ('zz-teste-c.example', d,      'ZZ', 20, null), ('zz-teste-c.example', d - 4,  'ZZ', 99, null), ('zz-teste-c.example', d - 10, 'ZZ', 99, null),
    ('zz-teste-d.example', d,      'ZZ', 10, null), ('zz-teste-d.example', d - 9,  'ZZ', 25, null), ('zz-teste-d.example', d - 5, 'ZZ', 12, null),
    ('zz-teste-e.example', d - 1,  'ZZ', 500, null),                    -- sem medição no último dia
    ('zz-teste-e.example', d,      'ZY', 3, null),                      -- só noutro país
    ('zz-teste-g.example', d,      'ZZ', 0, null),                      -- 0 anúncios
    ('zz-teste-h.example', d - 3,  'ZZ', null, 15);                     -- só Google

  select coalesce(jsonb_agg(jsonb_build_array(x.posicao, x.dominio, x.anuncios_meta, x.variacao_7d, x.anuncios_google,
                                              x.top_colecao, x.top_colecao_anuncios, x.dia, x.meta_page_id, x.nichos) order by x.posicao), '[]'::jsonb)
    into r from public.ranking_lojas('zz') x;
  esperado := jsonb_build_array(
    jsonb_build_array(1, 'zz-teste-a.example', 50, 10,   7,    'https://zz-teste-a.example/collections/um', 31, d, '111111111111', array['Roupa Feminina']),
    jsonb_build_array(2, 'zz-teste-b.example', 30, 10,   null, null, null, d, null, array['House Decor']),
    jsonb_build_array(3, 'zz-teste-c.example', 20, null, null, null, null, d, null, array[]::text[]),
    jsonb_build_array(4, 'zz-teste-d.example', 10, -15,  null, null, null, d, null, array[]::text[]),
    jsonb_build_array(5, 'zz-teste-h.example', null, null, 15, null, null, d, null, array[]::text[]));
  ok := r = esperado;

  -- limite de 20: 25 lojas no país ZY, com 1..25 anúncios
  for i in 1..25 loop
    insert into public.lojas (dominio) values (format('zz-teste-n%s.example', lpad(i::text, 2, '0')));
    insert into public.loja_historico (dominio, dia, pais, anuncios_meta) values (format('zz-teste-n%s.example', lpad(i::text, 2, '0')), d, 'ZY', i);
  end loop;
  select count(*), array_agg(x.anuncios_meta order by x.posicao) into n, pos from public.ranking_lojas('ZY') x;
  ok := ok and n = 20 and pos = array[25,24,23,22,21,20,19,18,17,16,15,14,13,12,11,10,9,8,7,6];

  -- um país sem medições e um país vazio/nulo: nenhuma linha, nenhum erro
  select count(*) into i from public.ranking_lojas('QQ');
  ok := ok and i = 0 and (select count(*) from public.ranking_lojas(null)) = 0;

  -- logo: o endereço vem no ranking; um endereço fora de fotos/lojas do Supabase é recusado
  update public.lojas set logo_url = 'https://abc.supabase.co/storage/v1/object/public/fotos/lojas/zz-teste.example-0123456789abcdef0123456789abcdef.png'
   where dominio = (select x.dominio from public.ranking_lojas('ZY') x where x.posicao = 1);
  ok := ok and (select count(*) from public.ranking_lojas('ZY') x where x.logo_url is not null) = 1
           and (select x.logo_url like '%/fotos/lojas/zz-teste.example-%' from public.ranking_lojas('ZY') x where x.posicao = 1);
  begin
    update public.lojas set logo_url = 'https://outro-site.example/logo.png' where dominio like 'zz-teste-n%';
    ok := false;
  exception when check_violation then null;
  end;

  ok := ok and not has_function_privilege('anon', 'public.ranking_lojas(text, integer)', 'execute')
           and has_function_privilege('authenticated', 'public.ranking_lojas(text, integer)', 'execute')
           and not (select prosecdef from pg_proc where oid = 'public.ranking_lojas(text, integer)'::regprocedure);

  raise exception 'LOJAS_RANKING % zz=% zy_n=% zy=%', case when ok then 'PASS' else 'FAIL' end, r, n, pos;
end $$;
