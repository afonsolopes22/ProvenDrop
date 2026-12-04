-- Teste de RLS · pagamento em atraso (0029): quem está em_atraso não lê feed_dia, verdes, colecao_historico,
-- colecao_terminada, colecao_kit nem o bucket kits; continua a ler a PRÓPRIA linha de subscritores (com o prazo);
-- um membro ativo lê tudo.
--
-- Correr:  supabase db query --linked --file supabase/tests/rls_atraso.sql
-- Usa uma conta de teste (is_test = true, 0026) ativa: lê como ela, põe-na em_atraso, volta a ler, e ACABA SEMPRE
-- NUM ERRO de propósito ("RLS_ATRASO PASS …" ou "RLS_ATRASO FAIL …"): o erro desfaz tudo, nada fica alterado.
-- O resultado é a mensagem do erro, só com contagens (sem e-mails).

do $$
declare
  u uuid;
  r jsonb := '{}'::jsonb;
  tem_prazo boolean;
  ok boolean;

  -- contagens vistas por quem está autenticado como `u`
  feed int; verdes int; hist int; term int; kitcol int; kits int; propria int; prazo_visivel boolean := null;
begin
  select user_id into u from public.subscritores
   where is_test and user_id is not null and estado = 'ativo' and bloqueado_em is null
     and (origem = 'direto' or (origem = 'click' and estado_click = 'validado'))
   limit 1;
  if u is null then raise exception 'RLS_ATRASO FAIL sem conta de teste ativa'; end if;
  select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'subscritores' and column_name = 'prazo_pagamento') into tem_prazo;

  for passo in 1..2 loop
    if passo = 2 then
      update public.subscritores set estado = 'em_atraso', em_atraso_desde = now() where user_id = u;
      if tem_prazo then execute 'update public.subscritores set prazo_pagamento = now() + interval ''3 days'' where user_id = $1' using u; end if;
    end if;
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into feed    from public.feed_dia;
    select count(*) into verdes  from public.verdes;
    select count(*) into hist    from public.colecao_historico;
    select count(*) into term    from public.colecao_terminada;
    select count(*) into kitcol  from public.colecao_kit;
    select count(*) into kits    from storage.objects where bucket_id = 'kits';
    select count(*) into propria from public.subscritores;
    if passo = 2 and tem_prazo then execute 'select bool_and(prazo_pagamento is not null) from public.subscritores' into prazo_visivel; end if;
    execute 'reset role';
    r := r || jsonb_build_object(case passo when 1 then 'ativo' else 'em_atraso' end,
      jsonb_build_object('feed_dia', feed, 'verdes', verdes, 'colecao_historico', hist, 'colecao_terminada', term, 'colecao_kit', kitcol, 'kits', kits, 'propria_linha', propria));
  end loop;

  ok := (r #>> '{ativo,feed_dia}')::int > 0 and (r #>> '{ativo,verdes}')::int > 0 and (r #>> '{ativo,colecao_historico}')::int > 0
    and (r #>> '{ativo,kits}')::int > 0 and (r #>> '{ativo,propria_linha}')::int = 1
    and (r #>> '{em_atraso,feed_dia}')::int = 0 and (r #>> '{em_atraso,verdes}')::int = 0 and (r #>> '{em_atraso,colecao_historico}')::int = 0
    and (r #>> '{em_atraso,colecao_terminada}')::int = 0 and (r #>> '{em_atraso,colecao_kit}')::int = 0 and (r #>> '{em_atraso,kits}')::int = 0
    and (r #>> '{em_atraso,propria_linha}')::int = 1 and coalesce(prazo_visivel, false);
  raise exception 'RLS_ATRASO % % prazo_visivel=%', case when ok then 'PASS' else 'FAIL' end, r, coalesce(prazo_visivel::text, 'sem coluna');
end $$;
