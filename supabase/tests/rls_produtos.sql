-- Teste de RLS · Products (0043): um membro ativo lê produtos, produto_lojas e produto_historico; quem está com o
-- pagamento em atraso não lê nada; ninguém autenticado escreve; anónimos não têm acesso. E ainda: o id real
-- ("loja.com/products/handle", com "/" e ".") é aceite; a foto fora do bucket é recusada; apagar o produto leva as
-- lojas e o histórico; nenhum número nasce a 0; a etiqueta de orçamento de feed_dia (DE high, FR mid, DK low, IE vazio).
--
-- Correr (só depois de a 0043 estar aplicada):  supabase db query --linked --file supabase/tests/rls_produtos.sql
-- Usa uma conta de teste (is_test = true, 0026) ativa e um produto inventado (zz-teste.example): lê como ela, põe-na
-- em_atraso, volta a ler, e ACABA SEMPRE NUM ERRO de propósito ("RLS_PRODUTOS PASS …" ou "RLS_PRODUTOS FAIL …"):
-- o erro desfaz tudo, nada fica alterado. O resultado só tem contagens (sem e-mails).

do $$
declare
  u uuid;
  r jsonb := '{}'::jsonb;
  ok boolean;
  g  constant text := 'zz-teste.example/products/zz-teste-rls';
  g2 constant text := 'zz-teste.example/products/zz-teste-rls-2';
  boa constant text := 'https://abcdefghij.supabase.co/storage/v1/object/public/fotos/produtos/zz-teste-rls-0123456789abcdef0123456789abcdef.jpg';
  pr int; lj int; hist int; escritas int := 0; fotos_recusadas int := 0; tab text; ma text; n int;
  orc jsonb;
begin
  select user_id into u from public.subscritores
   where is_test and user_id is not null and estado = 'ativo' and bloqueado_em is null
     and (origem = 'direto' or (origem = 'click' and estado_click = 'validado'))
   limit 1;
  if u is null then raise exception 'RLS_PRODUTOS FAIL sem conta de teste ativa'; end if;

  -- o produto inventado: 1 loja e 1 medição. O id tem "/" e ".", como os reais.
  insert into public.produtos (id_grupo, titulo, nicho, mercado_destaque, orcamento, estado, anuncios, imagem_url, atualizado_em)
    values (g, 'ZZ teste RLS', 'Roupa Feminina', 'DE', 'high', 'a bater', 7, boa, now());
  insert into public.produto_lojas (id_grupo, link_produto, loja, anuncios, meta_page_id)
    values (g, 'https://zz-teste.example/products/zz-teste-rls', 'zz-teste.example', 7, '123456789012345');
  insert into public.produto_historico (id_grupo, dia, anuncios_ativos) values (g, date '2030-01-20', 7);

  -- só o que é obrigatório: nenhum número pode nascer a 0 (sem medição = vazio)
  insert into public.produtos (id_grupo, estado, atualizado_em) values (g2, 'watching', now());
  insert into public.produto_lojas (id_grupo, link_produto) values (g2, 'https://zz-teste.example/products/zz-teste-rls-2');
  insert into public.produto_historico (id_grupo, dia) values (g2, date '2030-01-20');
  select count(*) into n from public.produtos p
    join public.produto_lojas l on l.id_grupo = p.id_grupo join public.produto_historico h on h.id_grupo = p.id_grupo
   where p.id_grupo = g2 and p.anuncios is null and p.dias_ativo is null and p.alcance_eu is null and p.alcance_n is null
     and p.referencia is null and p.preco_min is null and p.preco_max is null and p.orcamento is null and p.imagem_url is null
     and l.anuncios is null and l.alcance_eu is null and h.anuncios_ativos is null and h.alcance_eu is null;
  r := r || jsonb_build_object('sem_medicao_fica_vazio', n = 1);

  -- foto: só o bucket público "fotos", pasta produtos, token de 32 hex, .jpg
  foreach ma in array array[
    'https://outro-sitio.example/storage/v1/object/public/fotos/produtos/zz-teste-rls-0123456789abcdef0123456789abcdef.jpg',
    'https://abcdefghij.supabase.co/storage/v1/object/public/fotos/produtos/zz-teste-rls-0123456789abcdef0123456789abcdef.png',
    'https://abcdefghij.supabase.co/storage/v1/object/public/fotos/produtos/zz-teste-rls-0123456789abcdef0123456789abcde.jpg',
    'https://abcdefghij.supabase.co/storage/v1/object/public/fotos/lojas/zz-teste-rls-0123456789abcdef0123456789abcdef.jpg'
  ] loop
    begin
      update public.produtos set imagem_url = ma where id_grupo = g;
    exception when check_violation then fotos_recusadas := fotos_recusadas + 1;
    end;
  end loop;
  -- estado fora da lista: recusado
  begin
    update public.produtos set estado = 'fora' where id_grupo = g;
    r := r || jsonb_build_object('estado_invalido_recusado', false);
  exception when check_violation then r := r || jsonb_build_object('estado_invalido_recusado', true);
  end;

  for passo in 1..2 loop
    if passo = 2 then update public.subscritores set estado = 'em_atraso', em_atraso_desde = now() where user_id = u; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into pr   from public.produtos where id_grupo = g;
    select count(*) into lj   from public.produto_lojas where id_grupo = g;
    select count(*) into hist from public.produto_historico where id_grupo = g;
    if passo = 1 then
      -- escrita: recusada nas três tabelas, mesmo para um membro ativo (apagar e inserir)
      foreach tab in array array['produtos', 'produto_lojas', 'produto_historico'] loop
        begin
          execute format('delete from public.%I where id_grupo = %L', tab, g);
        exception when insufficient_privilege then escritas := escritas + 1;
        end;
      end loop;
      begin
        insert into public.produtos (id_grupo, estado, atualizado_em) values ('zz-teste.example/products/zz-teste-rls-3', 'a bater', now());
      exception when insufficient_privilege then escritas := escritas + 1;
      end;
      begin
        insert into public.produto_lojas (id_grupo, link_produto) values (g, 'https://zz-teste.example/products/outro');
      exception when insufficient_privilege then escritas := escritas + 1;
      end;
      begin
        insert into public.produto_historico (id_grupo, dia) values (g, date '2030-01-21');
      exception when insufficient_privilege then escritas := escritas + 1;
      end;
      begin
        update public.produtos set anuncios = 999 where id_grupo = g;
      exception when insufficient_privilege then escritas := escritas + 1;
      end;
    end if;
    execute 'reset role';
    r := r || jsonb_build_object(case passo when 1 then 'ativo' else 'em_atraso' end,
      jsonb_build_object('produtos', pr, 'produto_lojas', lj, 'produto_historico', hist));
  end loop;
  perform set_config('request.jwt.claims', '', true);

  -- a rotina (service role) apaga o produto: as lojas e o histórico vão com ele
  execute 'set local role service_role';
  delete from public.produtos where id_grupo = g;
  select (select count(*) from public.produto_lojas where id_grupo = g) + (select count(*) from public.produto_historico where id_grupo = g) into n;
  execute 'reset role';
  r := r || jsonb_build_object('fotos_recusadas', fotos_recusadas, 'escritas_recusadas', escritas, 'resto_depois_de_apagar', n,
    'anon_le', has_table_privilege('anon', 'public.produtos', 'select') or has_table_privilege('anon', 'public.produto_lojas', 'select')
            or has_table_privilege('anon', 'public.produto_historico', 'select'),
    'rls_ligada', (select bool_and(relrowsecurity) from pg_class where oid in ('public.produtos'::regclass, 'public.produto_lojas'::regclass, 'public.produto_historico'::regclass)));

  -- feed_dia.orcamento: a etiqueta que a migração deu às coleções antigas, pela mesma função e pelo mesmo UPDATE
  insert into public.feed_dia (dia, ordem, mercado_destaque) values
    (date '2099-01-01', 9901, 'DE'), (date '2099-01-01', 9902, 'FR'), (date '2099-01-01', 9903, 'DK'),
    (date '2099-01-01', 9904, 'IE'), (date '2099-01-01', 9905, null), (date '2099-01-01', 9906, ' gb ');
  insert into public.feed_dia (dia, ordem, mercado_destaque, orcamento) values (date '2099-01-01', 9907, 'DE', 'low');   -- já etiquetada: o backfill não lhe toca
  update public.feed_dia set orcamento = public.orcamento_de_mercado(mercado_destaque)
   where orcamento is null and public.orcamento_de_mercado(mercado_destaque) is not null and dia = date '2099-01-01';
  select jsonb_object_agg(ordem::text, orcamento) into orc from public.feed_dia where dia = date '2099-01-01';
  r := r || jsonb_build_object('orcamento', orc);
  begin
    update public.feed_dia set orcamento = 'medio' where dia = date '2099-01-01' and ordem = 9901;
    r := r || jsonb_build_object('orcamento_invalido_recusado', false);
  exception when check_violation then r := r || jsonb_build_object('orcamento_invalido_recusado', true);
  end;
  r := r || jsonb_build_object(
    'membro_le_orcamento', has_column_privilege('authenticated', 'public.feed_dia', 'orcamento', 'select'),
    'membro_le_zip_url', has_column_privilege('authenticated', 'public.feed_dia', 'zip_url', 'select'),
    'funcao_aberta', has_function_privilege('anon', 'public.orcamento_de_mercado(text)', 'execute')
                  or has_function_privilege('authenticated', 'public.orcamento_de_mercado(text)', 'execute'));

  ok := (r #>> '{ativo,produtos}')::int = 1 and (r #>> '{ativo,produto_lojas}')::int = 1 and (r #>> '{ativo,produto_historico}')::int = 1
    and (r #>> '{em_atraso,produtos}')::int = 0 and (r #>> '{em_atraso,produto_lojas}')::int = 0 and (r #>> '{em_atraso,produto_historico}')::int = 0
    and (r ->> 'escritas_recusadas')::int = 7 and not (r ->> 'anon_le')::boolean and (r ->> 'rls_ligada')::boolean
    and (r ->> 'fotos_recusadas')::int = 4 and (r ->> 'estado_invalido_recusado')::boolean and (r ->> 'sem_medicao_fica_vazio')::boolean
    and (r ->> 'resto_depois_de_apagar')::int = 0
    and orc = '{"9901":"high","9902":"mid","9903":"low","9904":null,"9905":null,"9906":"high","9907":"low"}'::jsonb
    and (r ->> 'orcamento_invalido_recusado')::boolean and (r ->> 'membro_le_orcamento')::boolean
    and not (r ->> 'membro_le_zip_url')::boolean and not (r ->> 'funcao_aberta')::boolean;
  raise exception 'RLS_PRODUTOS % %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;
