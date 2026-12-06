-- Teste de RLS · winning ads (0035): a mesma regra de feed_dia.
--   1. um membro ativo lê os winning ads de todas as coleções; não insere, não altera, não apaga;
--   2. quem está no teste grátis só lê os das coleções da lista mais recente;
--   3. quem está com o pagamento em atraso não lê nada;
--   4. a lista aceita no máximo 3 anúncios e tem de ser uma lista (check);
--   5. o upsert por link_colecao substitui a versão anterior (uma só linha, sem restos);
--   6. anónimos não têm acesso e a RLS está ligada.
--
-- Correr (só depois de a 0035 estar aplicada):  supabase db query --linked --file supabase/tests/rls_winning_ads.sql
-- Usa uma conta de teste (is_test = true, 0026) ativa e três coleções inventadas (zz-teste-rls.example, dias de 2099):
-- lê como ela, põe-na em teste, depois em_atraso, e ACABA SEMPRE NUM ERRO de propósito ("RLS_WINNING_ADS PASS …" ou
-- "RLS_WINNING_ADS FAIL …"): o erro desfaz tudo, nada fica alterado. O resultado só tem contagens (sem e-mails).

do $$
declare
  u uuid;
  r jsonb := '{}'::jsonb;
  ok boolean;
  n int; escritas int := 0; recusas int := 0; linhas int; tam int;
  la constant text := 'https://zz-teste-rls.example/collections/a';   -- na lista mais recente
  lb constant text := 'https://zz-teste-rls.example/collections/b';   -- numa lista anterior
  lc constant text := 'https://zz-teste-rls.example/collections/c';   -- fora das listas
  um constant jsonb := '[{"id": "1000000000000001", "formato": "video", "inicio": "2098-10-01", "alcance_eu": null, "gancho": "Invented hook", "oferta": null, "visto_em": "2099-01-02"}]';
begin
  select user_id into u from public.subscritores
   where is_test and user_id is not null and estado = 'ativo' and bloqueado_em is null
     and (origem = 'direto' or (origem = 'click' and estado_click = 'validado'))
   limit 1;
  if u is null then raise exception 'RLS_WINNING_ADS FAIL sem conta de teste ativa'; end if;

  insert into public.feed_dia (dia, ordem, link_colecao) values (date '2099-01-01', 9901, lb), (date '2099-01-02', 9901, la);
  insert into public.colecao_winning_ads (link_colecao, ads, visto_em) values (la, um, date '2099-01-02'), (lb, um, date '2099-01-02'), (lc, um, date '2099-01-02');

  -- 4. check: mais de 3 anúncios, ou algo que não é uma lista
  begin
    insert into public.colecao_winning_ads (link_colecao, ads) values ('https://zz-teste-rls.example/collections/d', um || um || um || um);
  exception when check_violation then recusas := recusas + 1;
  end;
  begin
    insert into public.colecao_winning_ads (link_colecao, ads) values ('https://zz-teste-rls.example/collections/e', '{"id": "1"}');
  exception when check_violation then recusas := recusas + 1;
  end;

  -- 5. reenvio: a versão mais recente substitui a anterior
  insert into public.colecao_winning_ads (link_colecao, ads, visto_em) values (lc, um || um || um, date '2099-01-01')
    on conflict (link_colecao) do update set ads = excluded.ads, visto_em = excluded.visto_em;
  insert into public.colecao_winning_ads (link_colecao, ads, visto_em) values (lc, um, date '2099-01-02')
    on conflict (link_colecao) do update set ads = excluded.ads, visto_em = excluded.visto_em;
  select count(*), max(jsonb_array_length(ads)) into linhas, tam from public.colecao_winning_ads where link_colecao = lc;

  for passo in 1..3 loop
    if passo = 2 then update public.subscritores set estado = 'teste' where user_id = u; end if;
    if passo = 3 then update public.subscritores set estado = 'em_atraso', em_atraso_desde = now() where user_id = u; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into n from public.colecao_winning_ads where link_colecao in (la, lb, lc);
    if passo = 1 then
      begin
        insert into public.colecao_winning_ads (link_colecao, ads) values ('https://zz-teste-rls.example/collections/f', '[]');
      exception when insufficient_privilege then escritas := escritas + 1;
      end;
      begin
        update public.colecao_winning_ads set ads = '[]' where link_colecao = la;
      exception when insufficient_privilege then escritas := escritas + 1;
      end;
      begin
        delete from public.colecao_winning_ads where link_colecao = la;
      exception when insufficient_privilege then escritas := escritas + 1;
      end;
    end if;
    execute 'reset role';
    r := r || jsonb_build_object(case passo when 1 then 'ativo' when 2 then 'teste' else 'em_atraso' end, n);
  end loop;
  r := r || jsonb_build_object('escritas_recusadas', escritas, 'check_recusas', recusas, 'reenvio_linhas', linhas, 'reenvio_anuncios', tam,
    'anon_le', has_table_privilege('anon', 'public.colecao_winning_ads', 'select'),
    'rls_ligada', (select relrowsecurity from pg_class where oid = 'public.colecao_winning_ads'::regclass));

  ok := (r ->> 'ativo')::int = 3 and (r ->> 'teste')::int = 1 and (r ->> 'em_atraso')::int = 0
    and (r ->> 'escritas_recusadas')::int = 3 and (r ->> 'check_recusas')::int = 2
    and (r ->> 'reenvio_linhas')::int = 1 and (r ->> 'reenvio_anuncios')::int = 1
    and not (r ->> 'anon_le')::boolean and (r ->> 'rls_ligada')::boolean;
  raise exception 'RLS_WINNING_ADS % %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;
