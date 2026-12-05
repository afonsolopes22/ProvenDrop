-- Teste de RLS · tema da área de membros (0031): o membro altera o tema da PRÓPRIA linha e nada mais.
--   1. autenticado como uma conta de teste, grava tema = 'dark' na própria linha → 1 linha alterada, valor lido de volta;
--   2. um valor fora de light/dark/system é recusado (check);
--   3. tentar gravar o tema na linha de OUTRO membro não altera nenhuma linha (RLS);
--   4. tentar alterar outras colunas da própria linha (estado, origem, email, acesso_fim, is_test) é recusado
--      (sem privilégio de update nessas colunas);
--   5. nichos e guia_visto continuam a poder ser alterados (a permissão antiga não se perdeu).
--
-- Correr (só depois de a 0031 estar aplicada):  supabase db query --linked --file supabase/tests/rls_tema.sql
-- Usa uma conta de teste (is_test = true, 0026) e ACABA SEMPRE NUM ERRO de propósito ("RLS_TEMA PASS …" ou
-- "RLS_TEMA FAIL …"): o erro desfaz tudo, nada fica alterado. O resultado só tem contagens (sem e-mails).

do $$
declare
  u uuid; outro uuid;
  r jsonb := '{}'::jsonb;
  n int; lido text; antes_outro text; depois_outro text;
  col text; recusadas int := 0; ok boolean;
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'subscritores' and column_name = 'tema') then
    raise exception 'RLS_TEMA FAIL a coluna tema não existe (aplicar a 0031 primeiro)';
  end if;
  select user_id into u from public.subscritores where is_test and user_id is not null limit 1;
  if u is null then raise exception 'RLS_TEMA FAIL sem conta de teste com sessão'; end if;
  select user_id into outro from public.subscritores where user_id is not null and user_id <> u limit 1;
  if outro is not null then select tema into antes_outro from public.subscritores where user_id = outro; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- 1. o próprio tema
  update public.subscritores set tema = 'dark' where user_id = u;
  get diagnostics n = row_count;
  select tema into lido from public.subscritores where user_id = u;
  r := r || jsonb_build_object('proprio_linhas', n, 'proprio_lido', lido);

  -- 2. valor inválido
  begin
    update public.subscritores set tema = 'purple' where user_id = u;
    r := r || jsonb_build_object('invalido', 'aceite');
  exception when check_violation then r := r || jsonb_build_object('invalido', 'recusado');
  end;

  -- 3. a linha de outro membro (sem filtro: a RLS só deixa ver e alterar a própria)
  update public.subscritores set tema = 'light' where user_id <> u;
  get diagnostics n = row_count;
  r := r || jsonb_build_object('outros_linhas', n);

  -- 4. outras colunas da própria linha
  foreach col in array array['estado', 'origem', 'email', 'acesso_fim', 'is_test'] loop
    begin
      execute format('update public.subscritores set %I = %I where user_id = $1', col, col) using u;
    exception when insufficient_privilege then recusadas := recusadas + 1;
    end;
  end loop;
  r := r || jsonb_build_object('outras_colunas_recusadas', recusadas);

  -- 5. as preferências de sempre
  update public.subscritores set nichos = nichos, guia_visto = guia_visto where user_id = u;
  get diagnostics n = row_count;
  r := r || jsonb_build_object('nichos_guia_linhas', n);

  execute 'reset role';
  if outro is not null then select tema into depois_outro from public.subscritores where user_id = outro; end if;
  r := r || jsonb_build_object('outro_intacto', outro is null or antes_outro is not distinct from depois_outro, 'ha_outro_membro', outro is not null);

  ok := (r ->> 'proprio_linhas')::int = 1 and r ->> 'proprio_lido' = 'dark' and r ->> 'invalido' = 'recusado'
    and (r ->> 'outros_linhas')::int = 0 and (r ->> 'outras_colunas_recusadas')::int = 5
    and (r ->> 'nichos_guia_linhas')::int = 1 and (r ->> 'outro_intacto')::boolean;
  raise exception 'RLS_TEMA % %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;
