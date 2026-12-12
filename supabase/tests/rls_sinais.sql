-- Teste de RLS · Sinais das coleções (0044 e 0045, colecao_sinais): um membro ativo lê; quem está com o pagamento em atraso
-- ou bloqueado não lê nada; ninguém autenticado escreve (nem insert, nem update, nem delete); anónimos não têm
-- acesso; a tabela recusa um tipo desconhecido e um link que não é http(s). Desde a 0045 aceita também os cinco tipos
-- novos (pico, kpi_colecao, idade_anuncios, todo_ano, cpc_categoria): um insert de cada, pela service role.
--
-- Correr (só depois de a 0044 e a 0045 estarem aplicadas):  supabase db query --linked --file supabase/tests/rls_sinais.sql
-- Usa uma conta de teste (is_test = true, 0026) ativa e sete linhas inventadas (link zz-teste-rls.example, dia
-- 2099-01-01: nunca é o "último dia" de ninguém, porque tudo é desfeito). Todas as instruções filtram por esse link:
-- as linhas verdadeiras da rotina não são lidas, alteradas nem apagadas. Lê como a conta, põe-na em_atraso, volta a
-- ler, bloqueia-a, volta a ler, e ACABA SEMPRE NUM ERRO de propósito ("RLS_SINAIS PASS …" ou "RLS_SINAIS FAIL …"):
-- o erro desfaz tudo, nada fica alterado. O resultado só tem contagens (sem e-mails).

do $$
declare
  u uuid;
  r jsonb := '{}'::jsonb;
  ok boolean;
  n int; escritas int := 0; recusas int := 0; anon_le boolean := true;
  lk constant text := 'https://zz-teste-rls.example/collections/sinais';
  d constant date := date '2099-01-01';
begin
  select user_id into u from public.subscritores
   where is_test and user_id is not null and estado = 'ativo' and bloqueado_em is null
     and (origem = 'direto' or (origem = 'click' and estado_click = 'validado'))
   limit 1;
  if u is null then raise exception 'RLS_SINAIS FAIL sem conta de teste ativa'; end if;

  -- como a rotina (service role): duas linhas, uma delas só com as colunas obrigatórias
  insert into public.colecao_sinais (link_colecao, dia, tipo, detalhe, novo, alertar)
    values (lk, d, 'queda', '{"de": 28, "para": 17, "dias": 3}'::jsonb, true, true);
  insert into public.colecao_sinais (link_colecao, dia, tipo) values (lk, d, 'concorrencia');
  select count(*) into n from public.colecao_sinais where link_colecao = lk and tipo = 'concorrencia' and alertar = false and criado_em is not null;
  r := r || jsonb_build_object('valores_por_omissao', n);

  -- 0045: um insert de cada tipo novo, como a rotina (só o pico pode vir com alertar = true)
  insert into public.colecao_sinais (link_colecao, dia, tipo, detalhe, novo, alertar) values
    (lk, d, 'pico', '{"paises": [{"pais": "DE", "semanas": 3, "semana_pico": "2027-W03"}, {"pais": "FR", "semanas": 5, "semana_pico": "2027-W05", "alerta": true}]}'::jsonb, true, true),
    (lk, d, 'kpi_colecao', '{"pais": "DE", "alcance_7d": 310000, "minimo": 250000, "ok": true, "fonte": "pais"}'::jsonb, true, false),
    (lk, d, 'idade_anuncios', '{"pais": "US", "dias": 12, "fase": "ideal"}'::jsonb, true, false),
    (lk, d, 'todo_ano', '{"paises": ["DE", "GB"]}'::jsonb, true, false),
    (lk, d, 'cpc_categoria', '{"pais": "DE", "cpc": 0.48, "moeda": "USD", "volume": 12100, "fonte": "google"}'::jsonb, true, false);
  select count(*) into n from public.colecao_sinais where link_colecao = lk and tipo in ('pico', 'kpi_colecao', 'idade_anuncios', 'todo_ano', 'cpc_categoria');
  r := r || jsonb_build_object('tipos_novos', n);

  -- o que a tabela recusa a toda a gente: tipo desconhecido, link que não é http(s), a mesma linha duas vezes
  begin
    insert into public.colecao_sinais (link_colecao, dia, tipo) values (lk, d, 'outro');
  exception when check_violation then recusas := recusas + 1;
  end;
  begin
    insert into public.colecao_sinais (link_colecao, dia, tipo) values ('zz-teste-rls.example/collections/sinais', d, 'queda');
  exception when check_violation then recusas := recusas + 1;
  end;
  begin
    insert into public.colecao_sinais (link_colecao, dia, tipo) values (lk, d, 'queda');
  exception when unique_violation then recusas := recusas + 1;
  end;
  r := r || jsonb_build_object('recusas_da_tabela', recusas);

  for passo in 1..3 loop
    if passo = 2 then update public.subscritores set estado = 'em_atraso', em_atraso_desde = now() where user_id = u; end if;
    if passo = 3 then update public.subscritores set estado = 'ativo', em_atraso_desde = null, bloqueado_em = now() where user_id = u; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into n from public.colecao_sinais where link_colecao = lk;
    if passo = 1 then
      -- escrita: recusada, mesmo para um membro ativo
      begin
        insert into public.colecao_sinais (link_colecao, dia, tipo) values (lk, d, 'expansao');
      exception when insufficient_privilege then escritas := escritas + 1;
      end;
      begin
        update public.colecao_sinais set alertar = false where link_colecao = lk;
      exception when insufficient_privilege then escritas := escritas + 1;
      end;
      begin
        delete from public.colecao_sinais where link_colecao = lk;
      exception when insufficient_privilege then escritas := escritas + 1;
      end;
    end if;
    execute 'reset role';
    r := r || jsonb_build_object(case passo when 1 then 'ativo_le' when 2 then 'em_atraso_le' else 'bloqueado_le' end, n);
  end loop;

  -- anónimo: nem chega à tabela
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  begin
    select count(*) into n from public.colecao_sinais where link_colecao = lk;
    anon_le := true;
  exception when insufficient_privilege then anon_le := false;
  end;
  execute 'reset role';

  -- nada foi escrito por trás: as sete linhas de teste continuam como entraram
  select count(*) into n from public.colecao_sinais where link_colecao = lk and (tipo, alertar) in (('queda', true), ('concorrencia', false),
    ('pico', true), ('kpi_colecao', false), ('idade_anuncios', false), ('todo_ano', false), ('cpc_categoria', false));
  r := r || jsonb_build_object('escritas_recusadas', escritas, 'linhas_intactas', n, 'anon_le', anon_le,
    'anon_permissoes', has_table_privilege('anon', 'public.colecao_sinais', 'select') or has_table_privilege('anon', 'public.colecao_sinais', 'insert')
                    or has_table_privilege('anon', 'public.colecao_sinais', 'update') or has_table_privilege('anon', 'public.colecao_sinais', 'delete'),
    'authenticated_escreve', has_table_privilege('authenticated', 'public.colecao_sinais', 'insert') or has_table_privilege('authenticated', 'public.colecao_sinais', 'update')
                    or has_table_privilege('authenticated', 'public.colecao_sinais', 'delete') or has_table_privilege('authenticated', 'public.colecao_sinais', 'truncate'),
    'service_role_escreve', has_table_privilege('service_role', 'public.colecao_sinais', 'insert') and has_table_privilege('service_role', 'public.colecao_sinais', 'update')
                    and has_table_privilege('service_role', 'public.colecao_sinais', 'delete') and has_table_privilege('service_role', 'public.colecao_sinais', 'select'),
    'politicas', (select count(*) from pg_policies where schemaname = 'public' and tablename = 'colecao_sinais'),
    'politicas_de_escrita', (select count(*) from pg_policies where schemaname = 'public' and tablename = 'colecao_sinais' and cmd <> 'SELECT'),
    'rls_ligada', (select relrowsecurity from pg_class where oid = 'public.colecao_sinais'::regclass),
    'checks_de_tipo', (select count(*) from pg_constraint where conrelid = 'public.colecao_sinais'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%queda%'));

  ok := (r ->> 'valores_por_omissao')::int = 1 and (r ->> 'recusas_da_tabela')::int = 3
    and (r ->> 'tipos_novos')::int = 5 and (r ->> 'checks_de_tipo')::int = 1
    and (r ->> 'ativo_le')::int = 7 and (r ->> 'em_atraso_le')::int = 0 and (r ->> 'bloqueado_le')::int = 0
    and (r ->> 'escritas_recusadas')::int = 3 and (r ->> 'linhas_intactas')::int = 7
    and not (r ->> 'anon_le')::boolean and not (r ->> 'anon_permissoes')::boolean
    and not (r ->> 'authenticated_escreve')::boolean and (r ->> 'service_role_escreve')::boolean
    and (r ->> 'politicas')::int = 1 and (r ->> 'politicas_de_escrita')::int = 0 and (r ->> 'rls_ligada')::boolean;
  raise exception 'RLS_SINAIS % %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;
