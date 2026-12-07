-- Teste de RLS · Saved (0041, colecoes_guardadas): cada membro só lê, escreve e apaga as SUAS coleções guardadas;
-- quem está com o pagamento em atraso não lê nem grava; guardar duas vezes a mesma coleção não duplica; o limite é
-- de 50 por membro; o membro não escolhe o dono nem a data da linha; anónimos não têm acesso.
--
-- Correr (só depois de a 0041 estar aplicada):  supabase db query --linked --file supabase/tests/rls_guardadas.sql
-- Em local (sem tocar em produção): o mesmo ficheiro corre numa base de teste só com o que a 0041 precisa
-- (auth.users, auth.uid(), subscritores, tem_acesso e membro_ativo_direto copiados das migrações).
--
-- Usa DUAS contas de teste (is_test = true, 0026) ativas e ligações inventadas (zz-teste-rls.example): escreve como
-- cada uma, põe a primeira em_atraso, volta a tentar, e ACABA SEMPRE NUM ERRO de propósito ("RLS_GUARDADAS PASS …"
-- ou "RLS_GUARDADAS FAIL …"): o erro desfaz tudo, nada fica alterado. O resultado só tem contagens (sem e-mails).

do $$
declare
  a uuid; b uuid;
  r jsonb := '{}'::jsonb;
  ok boolean;
  n int; m int; recusas int;
  base constant text := 'https://zz-teste-rls.example/collections/';
  -- tudo o que fica na tabela destas duas contas, visto sem RLS (para confirmar que nada mudou por trás)
  de_a int; de_b int; nota_b text;
begin
  select user_id into a from public.subscritores
   where is_test and user_id is not null and estado = 'ativo' and bloqueado_em is null
     and (origem = 'direto' or (origem = 'click' and estado_click = 'validado'))
   order by user_id limit 1;
  select user_id into b from public.subscritores
   where is_test and user_id is not null and estado = 'ativo' and bloqueado_em is null
     and (origem = 'direto' or (origem = 'click' and estado_click = 'validado'))
     and user_id <> a
   order by user_id limit 1;
  if a is null or b is null then raise exception 'RLS_GUARDADAS FAIL são precisas duas contas de teste ativas'; end if;
  -- as contas de teste começam sem guardadas de teste (o que já tiverem de verdade fica de fora das contas abaixo)
  delete from public.colecoes_guardadas where user_id in (a, b);

  -- ── B guarda uma coleção, com nota ──────────────────────────────────────────────────────────────────────────
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.colecoes_guardadas (link_colecao, nota) values (base || 'de-b', 'nota de B');
  select count(*) into n from public.colecoes_guardadas;
  execute 'reset role';
  r := r || jsonb_build_object('b_ve_as_suas', n);

  -- ── A: guarda, guarda outra vez (não duplica), não vê nem mexe nas de B, não escolhe dono nem data ──────────
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.colecoes_guardadas (link_colecao) values (base || 'c1');
  recusas := 0;
  begin
    insert into public.colecoes_guardadas (link_colecao) values (base || 'c1');
  exception when unique_violation then recusas := recusas + 1;
  end;
  insert into public.colecoes_guardadas (link_colecao) values (base || 'c1') on conflict (user_id, link_colecao) do nothing;
  select count(*) into n from public.colecoes_guardadas;
  select count(*) into m from public.colecoes_guardadas where user_id = b;
  r := r || jsonb_build_object('a_ve_as_suas', n, 'a_ve_as_de_b', m, 'duplicado_recusado', recusas);

  update public.colecoes_guardadas set nota = 'mexida por A' where link_colecao = base || 'de-b';
  get diagnostics n = row_count;
  delete from public.colecoes_guardadas where link_colecao = base || 'de-b';
  get diagnostics m = row_count;
  r := r || jsonb_build_object('a_altera_de_b', n, 'a_apaga_de_b', m);

  recusas := 0;
  begin   -- uma linha em nome de B
    insert into public.colecoes_guardadas (user_id, link_colecao) values (b, base || 'forjada');
  exception when insufficient_privilege then recusas := recusas + 1;
  end;
  begin   -- a data em que guardou (o "was X ads" depende dela)
    insert into public.colecoes_guardadas (link_colecao, guardada_em) values (base || 'antiga', now() - interval '30 days');
  exception when insufficient_privilege then recusas := recusas + 1;
  end;
  begin
    update public.colecoes_guardadas set guardada_em = now() - interval '30 days' where link_colecao = base || 'c1';
  exception when insufficient_privilege then recusas := recusas + 1;
  end;
  begin
    update public.colecoes_guardadas set user_id = b where link_colecao = base || 'c1';
  exception when insufficient_privilege then recusas := recusas + 1;
  end;
  begin   -- nota com mais de 200 caracteres
    update public.colecoes_guardadas set nota = repeat('x', 201) where link_colecao = base || 'c1';
  exception when check_violation then recusas := recusas + 1;
  end;
  r := r || jsonb_build_object('forjar_recusado', recusas);

  -- a nota própria, até 200 caracteres, grava
  update public.colecoes_guardadas set nota = repeat('x', 200) where link_colecao = base || 'c1';
  get diagnostics n = row_count;
  r := r || jsonb_build_object('a_grava_nota', n);

  -- ── limite: 50 por membro ───────────────────────────────────────────────────────────────────────────────────
  for i in 2..50 loop
    insert into public.colecoes_guardadas (link_colecao) values (base || 'c' || i);
  end loop;
  select count(*) into n from public.colecoes_guardadas;
  recusas := 0;
  begin
    insert into public.colecoes_guardadas (link_colecao) values (base || 'c51');
  exception when check_violation then recusas := recusas + 1;
  end;
  -- com 50, voltar a guardar uma que já lá está é "já guardada" (único), não "limite"
  begin
    insert into public.colecoes_guardadas (link_colecao) values (base || 'c1');
  exception when unique_violation then recusas := recusas + 1;
  end;
  select count(*) into m from public.colecoes_guardadas;
  r := r || jsonb_build_object('a_com_50', n, 'limite_recusas', recusas, 'a_depois_do_limite', m);
  -- apagar uma abre lugar para outra
  delete from public.colecoes_guardadas where link_colecao = base || 'c50';
  get diagnostics n = row_count;
  insert into public.colecoes_guardadas (link_colecao) values (base || 'c51');
  select count(*) into m from public.colecoes_guardadas;
  -- fica com 49: a seguir, em atraso, quem recusa o insert tem de ser a RLS e não o limite
  delete from public.colecoes_guardadas where link_colecao = base || 'c49';
  execute 'reset role';
  r := r || jsonb_build_object('a_apaga_a_sua', n, 'a_volta_a_50', m);

  -- nada de B mudou por trás
  select count(*), max(nota) into de_b, nota_b from public.colecoes_guardadas where user_id = b;
  r := r || jsonb_build_object('b_intacto', de_b = 1 and nota_b = 'nota de B');

  -- ── A com o pagamento em atraso: não lê nem grava ───────────────────────────────────────────────────────────
  update public.subscritores set estado = 'em_atraso', em_atraso_desde = now() where user_id = a;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.colecoes_guardadas;
  recusas := 0;
  begin
    insert into public.colecoes_guardadas (link_colecao) values (base || 'em-atraso');
  exception when insufficient_privilege then recusas := recusas + 1;
  end;
  update public.colecoes_guardadas set nota = 'em atraso' where link_colecao = base || 'c1';
  get diagnostics m = row_count;
  r := r || jsonb_build_object('atraso_le', n, 'atraso_insert_recusado', recusas, 'atraso_altera', m);
  delete from public.colecoes_guardadas where link_colecao like base || '%';
  get diagnostics m = row_count;
  execute 'reset role';
  select count(*) into de_a from public.colecoes_guardadas where user_id = a;
  r := r || jsonb_build_object('atraso_apaga', m, 'a_intacto', de_a = 49);

  r := r || jsonb_build_object(
    'anon', has_table_privilege('anon', 'public.colecoes_guardadas', 'select') or has_table_privilege('anon', 'public.colecoes_guardadas', 'insert')
         or has_table_privilege('anon', 'public.colecoes_guardadas', 'update') or has_table_privilege('anon', 'public.colecoes_guardadas', 'delete'),
    'rls_ligada', (select relrowsecurity from pg_class where oid = 'public.colecoes_guardadas'::regclass));

  ok := (r ->> 'b_ve_as_suas')::int = 1
    and (r ->> 'a_ve_as_suas')::int = 1 and (r ->> 'a_ve_as_de_b')::int = 0 and (r ->> 'duplicado_recusado')::int = 1
    and (r ->> 'a_altera_de_b')::int = 0 and (r ->> 'a_apaga_de_b')::int = 0
    and (r ->> 'forjar_recusado')::int = 5 and (r ->> 'a_grava_nota')::int = 1
    and (r ->> 'a_com_50')::int = 50 and (r ->> 'limite_recusas')::int = 2 and (r ->> 'a_depois_do_limite')::int = 50
    and (r ->> 'a_apaga_a_sua')::int = 1 and (r ->> 'a_volta_a_50')::int = 50
    and (r ->> 'b_intacto')::boolean
    and (r ->> 'atraso_le')::int = 0 and (r ->> 'atraso_insert_recusado')::int = 1 and (r ->> 'atraso_altera')::int = 0
    and (r ->> 'atraso_apaga')::int = 0 and (r ->> 'a_intacto')::boolean
    and not (r ->> 'anon')::boolean and (r ->> 'rls_ligada')::boolean;
  raise exception 'RLS_GUARDADAS % %', case when ok then 'PASS' else 'FAIL' end, r;
end $$;
