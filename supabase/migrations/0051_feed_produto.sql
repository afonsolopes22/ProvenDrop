-- 0051 · Feed diário com 1 coleção + 1 produto (2026-12-23, Afonso).
-- O feed da área de membros passa a poder trazer, além das coleções, um produto por dia. Uma linha de produto é uma
-- linha de feed_dia como as outras (mesma chave dia+ordem, mesmo id_curto, mesmo kit, mesma página /c/<id_curto>),
-- com três colunas novas:
--   tipo          text not null default 'colecao'  — 'colecao' | 'produto'. O publicador envia-o em todas as linhas;
--                                                    as linhas antigas ficam 'colecao'.
--   grupo         text  — id do produto (só nos produtos).
--   link_produto  text  — URL do produto (só nos produtos; num produto link_colecao = link_produto).
-- Sem estas colunas o publicador reenvia o feed sem elas e um produto ficaria gravado como coleção: por isso a
-- migração corrige também as linhas de produto que já lá estejam (link com "/products/"; grupo fica vazio nelas).
--
-- O que NÃO muda: a tabela verdes (o arquivo de aprovadas continua só com coleções; nada na base de dados deriva
-- uma verde a partir de feed_dia: não há vistas nem triggers), a RLS de feed_dia e o bucket dos kits.
-- Os membros leem feed_dia coluna a coluna (0039): as três colunas novas precisam do seu GRANT.

alter table public.feed_dia
  add column if not exists tipo         text not null default 'colecao',
  add column if not exists grupo        text,
  add column if not exists link_produto text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'feed_dia_tipo_check' and conrelid = 'public.feed_dia'::regclass) then
    alter table public.feed_dia add constraint feed_dia_tipo_check check (tipo in ('colecao', 'produto'));
  end if;
end $$;

-- Linhas de produto gravadas antes desta migração (como se fossem coleções).
update public.feed_dia set tipo = 'produto', link_produto = link_colecao
where link_colecao like '%/products/%' and tipo <> 'produto';

grant select (tipo, grupo, link_produto) on public.feed_dia to authenticated;

comment on column public.feed_dia.tipo is '''colecao'' | ''produto'' (0051). Um produto nunca entra em verdes.';
comment on column public.feed_dia.grupo is 'Id do produto (só quando tipo = ''produto'').';
comment on column public.feed_dia.link_produto is 'URL do produto (só quando tipo = ''produto''; igual a link_colecao).';

-- Pré-visualização pública de /c/<id> (0019): a mesma função, com mais um campo, "produto" (true quando a linha é um
-- produto), para a página dizer "A product…" em vez de "A collection…". Continua a não devolver a loja, o domínio,
-- o link nem o título exato. (A chave "tipo" já existia e é outra coisa: o tipo de artigo tirado da frase.)
-- Num produto a frase "Why it's working" e o tipo de artigo NÃO saem: a frase de um produto tende a dizer o nome
-- do produto, e o nome chega para encontrar a loja. A pré-visualização de um produto mostra só o nicho e os números.
create or replace function public.colecao_publica(p_id text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare
  r public.feed_dia;
  host text; base text; loja text;
  porque text; tipo text;
  norm constant text := '[^a-z0-9]';
begin
  if p_id is null or upper(trim(p_id)) !~ '^[A-HJ-NP-Z2-9]{6}$' then return null; end if;
  select * into r from public.feed_dia where id_curto = upper(trim(p_id)) order by dia desc, ordem limit 1;
  if not found or r.retirada is true then return null; end if;

  host := lower(coalesce(substring(coalesce(r.link_colecao, '') from '^[A-Za-z]+://(?:www\.)?([^/?#:]+)'), ''));
  base := regexp_replace(split_part(host, '.', 1), norm, '', 'g');
  loja := regexp_replace(lower(coalesce(r.loja, '')), norm, '', 'g');

  -- "Why it's working": safe when, without case, spaces or punctuation, it names neither the store nor the domain.
  porque := r.porque_funciona;
  if porque is not null and (
       (length(loja) >= 3 and regexp_replace(lower(porque), norm, '', 'g') like '%' || loja || '%')
    or (length(base) >= 4 and regexp_replace(lower(porque), norm, '', 'g') like '%' || base || '%')
    or lower(porque) ~ '(https?:|www\.|/collections/|/products/|\.(com|net|shop|store|co|io|de|fr|it|es|nl|uk|pt)\M)') then
    porque := null;
  end if;
  if r.tipo = 'produto' then porque := null; end if;   -- a product: never its sentence (it tends to name the product)
  -- Product type: the sentence up to the first ";" or ",", without the price part (" at …", " under …", …).
  if porque is not null then
    tipo := btrim(regexp_replace(split_part(split_part(porque, ';', 1), ',', 1), '\s+(at|under|from|for|with|around|over|between|in)\s.*$', '', 'i'));
    if length(tipo) < 4 or length(tipo) > 60 or tipo ~ '\d' then tipo := null; end if;
    -- never the exact collection (or product) title (that one is for members only): then the page shows the niche
    if tipo is not null and regexp_replace(lower(tipo), norm, '', 'g') = regexp_replace(lower(coalesce(r.colecao, '')), norm, '', 'g') then tipo := null; end if;
  end if;

  return jsonb_build_object(
    'id_curto', r.id_curto, 'nicho', r.nicho, 'tipo', tipo, 'produto', (r.tipo = 'produto'),
    'mercado_destaque', r.mercado_destaque, 'paises_ads', r.paises_ads, 'plataformas', r.plataformas,
    'estado', r.estado, 'veredito', r.veredito, 'score', r.score,
    'anuncios_meta', r.anuncios_meta, 'anuncios_google', r.anuncios_google, 'anuncios_ativos', r.anuncios_ativos,
    'dias_ativo', r.dias_ativo, 'data_inicio', r.data_inicio, 'alcance_eu', r.alcance_eu,
    'porque_funciona', porque,
    'tem_foto', coalesce(r.imagem_url ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/fotos/[A-Za-z0-9/_.-]+$', false));
end $function$;

-- O PostgREST relê o esquema: sem isto o publicador podia ver "coluna inexistente" e reenviar o feed sem tipo.
notify pgrst, 'reload schema';
