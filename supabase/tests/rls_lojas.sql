-- Teste de RLS · Store research (0032): um membro ativo lê lojas, loja_historico, loja_top_colecoes e o ranking;
-- quem está com o pagamento em atraso não lê nada; ninguém autenticado escreve; anónimos não têm acesso.
--
-- Correr (só depois de a 0032 estar aplicada):  supabase db query --linked --file supabase/tests/rls_lojas.sql
-- Usa uma conta de teste (is_test = true, 0026) ativa e uma loja inventada (zz-teste-rls.example, país ZZ): lê como
-- ela, põe-na em_atraso, volta a ler, e ACABA SEMPRE NUM ERRO de propósito ("RLS_LOJAS PASS …" ou
-- "RLS_LOJAS FAIL …"): o erro desfaz tudo, nada fica alterado. O resultado só tem contagens (sem e-mails).

do $$
declare
  u uuid;
  r jsonb := '{}'::jsonb;
  ok boolean;
  lj int; hist int; tops int; rank int; escritas int := 0; tab text;
begin
  select user_id into u from public.subscritores
   where is_test and user_id is not null and estado = 'ativo' and bloqueado_em is null
     and (origem = 'direto' or (origem = 'click' and estado_click = 'validado'))
   limit 1;
  if u is null then raise exception 'RLS_LOJAS FAIL sem conta de teste ativa'; end if;

  insert into public.lojas (dominio) values ('zz-teste-rls.example');
  insert into public.loja_historico (dominio, dia, pais, anuncios_meta) values ('zz-teste-rls.example', date '2030-01-20', 'ZZ', 12);
  insert into public.loja_top_colecoes (dominio, ordem, link_colecao, anuncios, visto_em) values ('zz-teste-rls.example', 1, 'https://zz-teste-rls.example/collections/x', 5, date '2030-01-20');

  for passo in 1..2 loop
    if passo = 2 then update public.subscritores set estado = 'em_atraso', em_atraso_desde = now() where user_id = u; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into lj   from public.lojas where dominio = 'zz-teste-rls.example';
    select count(*) into hist from public.loja_historico where dominio = 'zz-teste-rls.example';
    select count(*) into tops from public.loja_top_colecoes where dominio = 'zz-teste-rls.example';
    select count(*) into rank from public.ranking_lojas('ZZ');
    if passo = 1 then
      -- escrita: recusada nas três tabelas, mesmo para um membro ativo
      foreach tab in array array['lojas', 'loja_historico', 'loja_top_colecoes'] loop
        begin
          execute format('delete from public.%I where dominio = %L', tab, 'zz-teste-rls.example');
        exception when insufficient_privilege then escritas := escritas + 1;
        end;
      end loop;
      begin
        insert into public.lojas (dominio) values ('zz-teste-rls2.example');
      exception when insufficient_privilege then escritas := escritas + 1;
      end;
    end if;
    execute 'reset role';
    r := r || jsonb_build_object(case passo when 1 then 'ativo' else 'em_atraso' end,
      jsonb_build_object('lojas', lj, 'loja_historico', hist, 'loja_top_colecoes', tops, 'ranking', rank));
  end loop;
  r := r || jsonb_build_object('escritas_recusadas', escritas,
    'anon_le', has_table_privilege('anon', 'public.lojas', 'select') or has_table_privilege('anon', 'public.loja_historico', 'select')
            or has_table_privilege('anon', 'public.loja_top_colecoes', 'select'),
    'rls_ligada', (select bool_and(relrowsecurity) from pg_class where oid in ('public.lojas'::regclass, 'public.loja_historico'::regclass, 'public.loja_top_colecoes'::regclass)));

  ok := (r #>> '{ativo,lojas}')::int = 1 and (r #>> '{ativo,loja_historico}')::int = 1 and (r #>> '{ativo,loja_top_colecoes}')::int = 1
    and (r #>> '{ativo,ranking}')::int = 1
    and (r #>> '{em_atraso,lojas}')::int = 0 and (r #>> '{em_atraso,loja_historico}')::int = 0 and (r #>> '{em_atraso,loja_top_colecoes}')::int = 0
    and (r #>> '{em_atraso,ranking}')::int = 0
    and (r ->> 'escritas_recusadas')::int = 4 and not (r ->> 'anon_le')::boolean and (r ->> 'rls_ligada')::boolean;
  raise exception 'RLS_LOJAS % %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;
