-- Teste de RLS · Trending (0036): um membro ativo lê trending_keywords e trending_series; quem está com o pagamento
-- em atraso não lê nada; ninguém autenticado escreve; anónimos não têm acesso.
--
-- Correr (só depois de a 0036 estar aplicada):  supabase db query --linked --file supabase/tests/rls_trending.sql
-- Usa uma conta de teste (is_test = true, 0026) ativa e uma keyword inventada (país ZZ): lê como ela, põe-na
-- em_atraso, volta a ler, e ACABA SEMPRE NUM ERRO de propósito ("RLS_TRENDING PASS …" ou "RLS_TRENDING FAIL …"):
-- o erro desfaz tudo, nada fica alterado. O resultado só tem contagens (sem e-mails).

do $$
declare
  u uuid;
  r jsonb := '{}'::jsonb;
  ok boolean;
  kw int; ser int; escritas int := 0; tab text;
begin
  select user_id into u from public.subscritores
   where is_test and user_id is not null and estado = 'ativo' and bloqueado_em is null
     and (origem = 'direto' or (origem = 'click' and estado_click = 'validado'))
   limit 1;
  if u is null then raise exception 'RLS_TRENDING FAIL sem conta de teste ativa'; end if;

  insert into public.trending_keywords (pais, keyword, keyword_en, nicho, d30, pico_mes, anuncios_meta, atualizado_em)
    values ('ZZ', 'zz teste rls', 'zz rls test', 'House Decor', 42, 11, 7, date '2030-01-20');
  insert into public.trending_series (pais, keyword, semana, google, anuncios_meta)
    values ('ZZ', 'zz teste rls', date '2030-01-20', 55, 7);

  for passo in 1..2 loop
    if passo = 2 then update public.subscritores set estado = 'em_atraso', em_atraso_desde = now() where user_id = u; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into kw  from public.trending_keywords where pais = 'ZZ';
    select count(*) into ser from public.trending_series   where pais = 'ZZ';
    if passo = 1 then
      -- escrita: recusada nas duas tabelas, mesmo para um membro ativo
      foreach tab in array array['trending_keywords', 'trending_series'] loop
        begin
          execute format('delete from public.%I where pais = %L', tab, 'ZZ');
        exception when insufficient_privilege then escritas := escritas + 1;
        end;
        begin
          execute format('update public.%I set anuncios_meta = 0 where pais = %L', tab, 'ZZ');
        exception when insufficient_privilege then escritas := escritas + 1;
        end;
      end loop;
      begin
        insert into public.trending_keywords (pais, keyword) values ('ZZ', 'zz teste rls 2');
      exception when insufficient_privilege then escritas := escritas + 1;
      end;
      begin
        insert into public.trending_series (pais, keyword, semana) values ('ZZ', 'zz teste rls 2', date '2030-01-27');
      exception when insufficient_privilege then escritas := escritas + 1;
      end;
    end if;
    execute 'reset role';
    r := r || jsonb_build_object(case passo when 1 then 'ativo' else 'em_atraso' end,
      jsonb_build_object('trending_keywords', kw, 'trending_series', ser));
  end loop;
  r := r || jsonb_build_object('escritas_recusadas', escritas,
    'anon_le', has_table_privilege('anon', 'public.trending_keywords', 'select') or has_table_privilege('anon', 'public.trending_series', 'select'),
    'rls_ligada', (select bool_and(relrowsecurity) from pg_class where oid in ('public.trending_keywords'::regclass, 'public.trending_series'::regclass)));

  ok := (r #>> '{ativo,trending_keywords}')::int = 1 and (r #>> '{ativo,trending_series}')::int = 1
    and (r #>> '{em_atraso,trending_keywords}')::int = 0 and (r #>> '{em_atraso,trending_series}')::int = 0
    and (r ->> 'escritas_recusadas')::int = 6 and not (r ->> 'anon_le')::boolean and (r ->> 'rls_ligada')::boolean;
  raise exception 'RLS_TRENDING % %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;
