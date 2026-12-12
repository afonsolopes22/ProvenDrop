-- 0045 · Sinais das coleções: cinco tipos novos (2026-12-12).
--
-- A rotina da noite passa a gravar em colecao_sinais (0044) mais cinco tipos de linha, que a área de membros mostra ao
-- lado dos selos que já existem (/sinais.js) e, no caso do pico, o e-mail diário leva na secção "Alerts on your saved
-- collections" quando alertar = true:
--       pico            {"paises": [{"pais": "DE", "semanas": 3, "semana_pico": "2027-W03"},
--                                   {"pais": "FR", "semanas": 5, "semana_pico": "2027-W05", "alerta": true}]}
--       kpi_colecao     {"pais": "DE", "alcance_7d": 310000, "minimo": 250000, "ok": true, "fonte": "pais" | "ue"}
--       idade_anuncios  {"pais": "US", "dias": 12, "fase": "cedo" | "ideal" | "saturacao"}
--       todo_ano        {"paises": ["DE", "GB"]}
--       cpc_categoria   {"pais": "DE", "cpc": 0.48, "moeda": "USD", "volume": 12100, "fonte": "google"}
--
-- Só muda o CHECK da coluna tipo, que passa a aceitar também estes cinco. Nada mais muda: colunas, chave, índices,
-- RLS, política e permissões ficam como a 0044 os deixou.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0045_sinais_tipos.sql
-- Testar:   supabase db query --linked --file supabase/tests/rls_sinais.sql   (tem de dar "RLS_SINAIS PASS")
-- Idempotente (pode correr várias vezes). Precisa da 0044. Reverter: repor o CHECK da 0044 (só depois de apagar as
-- linhas dos tipos novos).
-- ORDEM: pode ser aplicada antes da app nova; a app e o e-mail antigos ignoram os tipos que não conhecem.

do $$
declare
  c record;
begin
  -- o CHECK da 0044 foi criado sem nome (o Postgres deu-lhe um): procura-se pelo que diz, não pelo nome
  for c in
    select conname from pg_constraint
     where conrelid = 'public.colecao_sinais'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) like '%tipo%' and pg_get_constraintdef(oid) like '%queda%'
  loop
    execute format('alter table public.colecao_sinais drop constraint %I', c.conname);
  end loop;
  alter table public.colecao_sinais add constraint colecao_sinais_tipo_check
    check (tipo in ('queda', 'parou', 'expansao', 'proximo_mercado', 'concorrencia',
                    'pico', 'kpi_colecao', 'idade_anuncios', 'todo_ano', 'cpc_categoria'));
end $$;

comment on table public.colecao_sinais is 'Sinais das coleções calculados todas as noites pela rotina (queda, parou, expansao, proximo_mercado, concorrencia, pico, kpi_colecao, idade_anuncios, todo_ano, cpc_categoria). Uma linha por coleção, dia e tipo; link_colecao = feed_dia.link_colecao.';
comment on column public.colecao_sinais.detalhe is 'O que a rotina mediu, por tipo (ver 0044_sinais.sql e 0045_sinais_tipos.sql). O que não foi medido não vem: nunca um 0 inventado.';
