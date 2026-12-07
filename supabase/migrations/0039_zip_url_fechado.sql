-- 0039 · 2026-12-07 · zip_url deixa de ser legível pelos membros (permissões por coluna)
--
-- Objetivo: um membro com sessão deixa de conseguir ler feed_dia.zip_url e verdes.zip_url pela API
-- (hoje a área de membros já não os pede, mas a coluna continua legível por quem chamar a API à mão).
--
-- Como: permissões por coluna. O papel "authenticated" (membros) perde o SELECT à tabela inteira e recebe SELECT
-- coluna a coluna, em todas menos zip_url. As regras de linhas (RLS) ficam iguais.
--
-- Quem NÃO é afetado (usam a chave de serviço, que ignora estas permissões):
--   · a rotina diária (publicar_plataforma.py), que continua a escrever zip_url;
--   · a função email-diario;
--   · o bot da Click e a folha Google (nem sequer leem a base: usam o feed_bot.json e os links do Drive).
--
-- Antes de aplicar:
--   1. Qualquer página que ainda faça select("*") a estas tabelas com sessão de membro passa a dar erro 42501.
--      O main já usa colunas explícitas (PR 88) e o ramo click-teste-sem-cartao também (depois da junção).
--      Ramos antigos por publicar têm de juntar o main primeiro.
--   2. Daqui para a frente, cada coluna nova em feed_dia ou verdes precisa de um GRANT na sua migração
--      (grant select (coluna_nova) on public.feed_dia to authenticated;), além de entrar em COLS_FEED / COLS_VERDES no app.js.
--      Sem o GRANT a área de membros dá erro ao pedir essa coluna.
--
-- Alternativa considerada: uma view sem zip_url e a tabela fechada aos membros. Obriga a mudar o app.js para ler a
-- view e a repetir as regras de linhas na view; mais peças para o mesmo resultado. As permissões por coluna não
-- mudam nenhum nome nem nenhum código.
--
-- Reverter:  grant select on public.feed_dia to authenticated;  grant select on public.verdes to authenticated;

begin;

revoke select on public.feed_dia from authenticated;
grant select (
  dia, ordem, nicho, colecao, loja, link_colecao, score, veredito, mercado_destaque, mercados_verdes, paises_ads,
  estado, alcance_eu, anuncios_ativos, dias_ativo, trends_validados, keyword_en, keyword_it, zip_path, nota,
  atualizado_em, data_inicio, anuncios_meta, anuncios_google, plataformas, anunciante_google, kit_pronto, retirada,
  retirada_motivo, id_curto, trends_total, imagem_url, porque_funciona, scores_mercado, preco_min, preco_max, moeda,
  meta_page_id, data_analise, data_confirmacao, procura_mercado
) on public.feed_dia to authenticated;

revoke select on public.verdes from authenticated;
grant select (
  loja, colecao, nicho, link_colecao, score, veredito, mercado_destaque, mercados_verdes, paises_ads,
  trends_validados, alcance_eu, anuncios_ativos, dias_ativo, data_aprovacao, ainda_a_anunciar,
  anuncios_ultima_verificacao, ultima_verificacao, zip_path, nota, atualizado_em, data_inicio, anuncios_google,
  plataformas, trends_total
) on public.verdes to authenticated;

commit;

-- Verificação depois de aplicar (com a sessão de um membro de teste):
--   GET /rest/v1/feed_dia?select=zip_url&limit=1   → 401/403 "permission denied" (42501)
--   GET /rest/v1/feed_dia?select=<COLS_FEED>       → 200, como hoje
--   a área de membros abre Today, Library e uma coleção, e o Download kit funciona.
