-- 0040 · Método de cada medição de colecao_historico (2026-12-07).
--
-- O selo de tendência (selo.js) compara a última medição com a de cerca de 7 dias antes. Até 2026-12-05 a rotina
-- contava os anúncios Meta de outra maneira (pesquisa pelo URL da coleção, ou scroll curto) e via menos anúncios;
-- desde 2026-12-06 a tarefa da noite conta por DOMÍNIO (country=ALL, 10 scrolls, cartões com destino à coleção).
-- Comparar uma contagem com a outra mostrava crescimento que não existiu ("21 → 64 ads").
--
--   metodo:  'dominio'  contagem por domínio (o método atual; o único que o selo compara)
--            'url'      pesquisa pelo URL da coleção
--            'curto'    contagem parcial / limite inferior (scroll curto, cartões não todos carregados)
--            null       desconhecido (tudo o que é anterior, e as linhas que a rotina enviar sem método)
--
-- Sem CHECK de propósito: um valor inesperado vindo da rotina não deve fazer falhar o lote da noite inteiro; a área
-- de membros só reconhece 'dominio' e trata qualquer outro valor como "não comparável".
--
-- Preenchimento do que já existe: as linhas da tarefa da noite (fonte = 'evolucao') de 2026-12-06 em diante passam
-- a 'dominio'. Tudo o resto fica vazio. As medições que a rotina marcou como "limite inferior" / parciais só estão
-- na nota do base.json (a tabela não guarda a nota), por isso são marcadas 'curto' à parte, uma vez, a partir do
-- base.json (fora do repositório).
--
-- A rotina (publicar_plataforma.py --historico) passa a enviar o método de cada medição quando o base.json o tiver;
-- uma medição sem método não toca na coluna (não apaga o que aqui fica preenchido).
--
-- Leitura: a mesma política de sempre (o grant de select é à tabela, inclui a coluna nova). Escrita: só service role.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0040_historico_metodo.sql
-- Idempotente: pode correr mais de uma vez (só preenche linhas ainda sem método).

alter table public.colecao_historico add column if not exists metodo text;
comment on column public.colecao_historico.metodo is 'Como os anúncios Meta desse dia foram contados: dominio (método atual, o único que o selo de tendência compara), url, curto (contagem parcial) ou vazio (desconhecido).';

update public.colecao_historico
   set metodo = 'dominio'
 where metodo is null
   and dia >= date '2026-12-06'
   and fonte = 'evolucao';
