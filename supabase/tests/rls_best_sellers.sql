-- Teste de RLS · Best-sellers das lojas (0046): um membro ativo lê loja_best_sellers; quem está com o pagamento em
-- atraso não lê nada; ninguém autenticado escreve; anónimos não têm acesso. E ainda: só o obrigatório é aceite (o
-- resto fica vazio, nunca 0); a foto só no caminho onde a rotina a copia (fotos/lojas/<domínio>/<32 hex>.jpg); pos
-- fora de 1–10, preço negativo, moeda inválida, subida 0 e domínio com maiúsculas são recusados; a chave é
-- (dominio, pos); uma loja que não existe é recusada; apagar a loja leva os best-sellers.
--
-- Correr (só depois de a 0046 estar aplicada):  supabase db query --linked --file supabase/tests/rls_best_sellers.sql
-- Usa uma conta de teste (is_test = true, 0026) ativa e uma loja inventada (zz-teste-best.example): lê como ela,
-- põe-na em_atraso, volta a ler, e ACABA SEMPRE NUM ERRO de propósito ("RLS_BEST_SELLERS PASS …" ou
-- "RLS_BEST_SELLERS FAIL …"): o erro desfaz tudo, nada fica alterado. O resultado só tem contagens (sem e-mails).

do $$
declare
  u uuid;
  r jsonb := '{}'::jsonb;
  ok boolean;
  d  constant text := 'zz-teste-best.example';
  boa constant text := 'https://abcdefghij.supabase.co/storage/v1/object/public/fotos/lojas/zz-teste-best.example/0123456789abcdef0123456789abcdef.jpg';
  n int; linhas int; escritas int := 0; fotos_recusadas int := 0; valores_recusados int := 0; ma text; q text;
begin
  select user_id into u from public.subscritores
   where is_test and user_id is not null and estado = 'ativo' and bloqueado_em is null
     and (origem = 'direto' or (origem = 'click' and estado_click = 'validado'))
   limit 1;
  if u is null then raise exception 'RLS_BEST_SELLERS FAIL sem conta de teste ativa'; end if;

  insert into public.lojas (dominio) values (d);
  -- como a rotina envia: uma linha completa e uma só com o obrigatório
  insert into public.loja_best_sellers (dominio, pos, handle, titulo, preco, moeda, imagem_url, novo, subiu, visto_em)
    values (d, 1, 'zz-teste-um', 'ZZ teste um', 18, 'EUR', boa, false, 3, date '2030-01-20');
  insert into public.loja_best_sellers (dominio, pos, handle, visto_em) values (d, 2, 'zz-teste-dois', date '2030-01-20');
  select count(*) into n from public.loja_best_sellers
   where dominio = d and pos = 2 and titulo is null and preco is null and moeda is null and imagem_url is null
     and subiu is null and novo = false;
  r := r || jsonb_build_object('sem_valor_fica_vazio', n = 1);

  -- foto: só o bucket público "fotos", pasta lojas/<domínio>/, 32 hex, .jpg
  foreach ma in array array[
    'https://zz-teste-best.example/cdn/shop/files/foto.jpg',
    'https://abcdefghij.supabase.co/storage/v1/object/public/fotos/produtos/zz-teste-0123456789abcdef0123456789abcdef.jpg',
    'https://abcdefghij.supabase.co/storage/v1/object/public/fotos/lojas/zz-teste-best.example-0123456789abcdef0123456789abcdef.png',
    'https://abcdefghij.supabase.co/storage/v1/object/public/fotos/lojas/zz-teste-best.example/0123456789abcdef0123456789abcde.jpg',
    'https://abcdefghij.supabase.co/storage/v1/object/public/outro/lojas/zz-teste-best.example/0123456789abcdef0123456789abcdef.jpg'
  ] loop
    begin
      update public.loja_best_sellers set imagem_url = ma where dominio = d and pos = 1;
    exception when check_violation then fotos_recusadas := fotos_recusadas + 1;
    end;
  end loop;

  -- valores fora das regras: recusados (8 tentativas)
  foreach q in array array[
    format('insert into public.loja_best_sellers (dominio, pos, handle, visto_em) values (%L, 0, ''x'', date ''2030-01-20'')', d),
    format('insert into public.loja_best_sellers (dominio, pos, handle, visto_em) values (%L, 11, ''x'', date ''2030-01-20'')', d),
    format('update public.loja_best_sellers set preco = -1 where dominio = %L and pos = 1', d),
    format('update public.loja_best_sellers set moeda = ''eur'' where dominio = %L and pos = 1', d),
    format('update public.loja_best_sellers set subiu = 0 where dominio = %L and pos = 1', d),
    format('insert into public.loja_best_sellers (dominio, pos, handle, visto_em) values (%L, 1, ''repetido'', date ''2030-01-20'')', d),
    'insert into public.loja_best_sellers (dominio, pos, handle, visto_em) values (''zz-loja-que-nao-existe.example'', 1, ''x'', date ''2030-01-20'')',
    'insert into public.loja_best_sellers (dominio, pos, handle, visto_em) values (''ZZ-Teste-Best.example'', 1, ''x'', date ''2030-01-20'')'
  ] loop
    begin
      execute q;
    exception when check_violation or unique_violation or foreign_key_violation then valores_recusados := valores_recusados + 1;
    end;
  end loop;

  for passo in 1..2 loop
    if passo = 2 then update public.subscritores set estado = 'em_atraso', em_atraso_desde = now() where user_id = u; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into linhas from public.loja_best_sellers where dominio = d;
    if passo = 1 then
      -- escrita: recusada mesmo para um membro ativo (apagar, inserir, alterar)
      foreach q in array array[
        format('delete from public.loja_best_sellers where dominio = %L', d),
        format('insert into public.loja_best_sellers (dominio, pos, handle, visto_em) values (%L, 3, ''x'', date ''2030-01-20'')', d),
        format('update public.loja_best_sellers set titulo = ''x'' where dominio = %L', d)
      ] loop
        begin
          execute q;
        exception when insufficient_privilege then escritas := escritas + 1;
        end;
      end loop;
    end if;
    execute 'reset role';
    r := r || jsonb_build_object(case passo when 1 then 'ativo' else 'em_atraso' end, linhas);
  end loop;

  -- a rotina (service role) substitui a lista: apaga o domínio e insere de novo; apagar a loja leva os best-sellers
  delete from public.loja_best_sellers where dominio = d;
  insert into public.loja_best_sellers (dominio, pos, handle, novo, visto_em) values (d, 1, 'zz-teste-novo', true, date '2030-01-27');
  select count(*) into n from public.loja_best_sellers where dominio = d;
  r := r || jsonb_build_object('substituida', n = 1);
  delete from public.lojas where dominio = d;
  select count(*) into n from public.loja_best_sellers where dominio = d;
  r := r || jsonb_build_object('cascata', n = 0);

  r := r || jsonb_build_object('fotos_recusadas', fotos_recusadas, 'valores_recusados', valores_recusados, 'escritas_recusadas', escritas,
    'anon_le', has_table_privilege('anon', 'public.loja_best_sellers', 'select'),
    'autenticado_escreve', has_table_privilege('authenticated', 'public.loja_best_sellers', 'insert')
                        or has_table_privilege('authenticated', 'public.loja_best_sellers', 'update')
                        or has_table_privilege('authenticated', 'public.loja_best_sellers', 'delete'),
    'rls_ligada', (select relrowsecurity from pg_class where oid = 'public.loja_best_sellers'::regclass));

  ok := (r ->> 'ativo')::int = 2 and (r ->> 'em_atraso')::int = 0
    and (r ->> 'sem_valor_fica_vazio')::boolean and (r ->> 'substituida')::boolean and (r ->> 'cascata')::boolean
    and (r ->> 'fotos_recusadas')::int = 5 and (r ->> 'valores_recusados')::int = 8 and (r ->> 'escritas_recusadas')::int = 3
    and not (r ->> 'anon_le')::boolean and not (r ->> 'autenticado_escreve')::boolean and (r ->> 'rls_ligada')::boolean;
  raise exception 'RLS_BEST_SELLERS % %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;
