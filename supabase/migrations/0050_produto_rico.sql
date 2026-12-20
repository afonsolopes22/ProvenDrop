-- 0050 · Página do produto mais rica (2026-12-19, Afonso: "está demasiado fraca").
-- Campos novos que a rotina da noite passa a recolher por produto; a área de membros só os lê. Todos opcionais:
-- um produto sem eles mostra a página como antes.
--   fotos          jsonb  — até 6 URLs do bucket público "fotos" do PRÓPRIO produto (a 1.ª = imagem_url). Copiadas
--                           para o bucket por publicar_plataforma, nunca ligadas à loja.
--   preco_riscado  numeric— preço "antes" (compare-at) quando a loja o mostra; null se não houver.
--   opcoes         jsonb  — variantes factuais: [{"nome":"Color","valores":["Navy","Black"]},{"nome":"Size",...}].
--   winning_ads    jsonb  — até 3 anúncios da loja que correm há mais tempo, com a MESMA regra das coleções
--                           (0035): NUNCA o criativo do concorrente, só texto. Cada item:
--                           {"id":"<id do anúncio na Meta>","formato":"image|video|carousel","inicio":"YYYY-MM-DD",
--                            "alcance_eu":<int|null>,"gancho":"<1 linha nossa>","oferta":"<1 linha nossa>"}.
--                           A área de membros mostra formato · há quanto corre · alcance · gancho/oferta + link à Meta.
--   winning_ads_em timestamptz — quando os winning_ads foram recolhidos.

alter table public.produtos
  add column if not exists fotos          jsonb,
  add column if not exists preco_riscado  numeric,
  add column if not exists opcoes         jsonb,
  add column if not exists winning_ads    jsonb,
  add column if not exists winning_ads_em timestamptz;
