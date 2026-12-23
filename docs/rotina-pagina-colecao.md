# Rotina: dados da página de cada coleção (2026-12-01)

> **2026-12-06:** as mudanças 1 a 5 já estão no `publicar_plataforma.py` do vault. A **mudança 5** (procura por
> mercado, coluna "Demand") foi aplicada em 2026-12-06 (5a a 5c) e as coleções já publicadas foram preenchidas.
> A regra 5d para o texto da rotina está em `_dados/provendrop/mudanca-5d.md`, no vault.

A área de membros passou a ter uma página por coleção (`app.html?c=<id>`). Essa página usa colunas novas em
`feed_dia` e uma tabela nova, `colecao_kit`, ambas criadas pela migração `supabase/migrations/0024_pagina_colecao.sql`,
que já está aplicada. As coleções publicadas até 1 de dezembro já foram preenchidas com
`scripts/preencher_pagina_colecao.py`.

Este documento diz o que a rotina tem de mudar para que **cada coleção nova** chegue com esses dados. As mudanças
são para o Claude do Cowork aplicar no vault:

- três mudanças em `_dados/publicar_plataforma.py`;
- uma regra no texto da rotina, para guardar sempre o id da página Meta.

Não é preciso mexer no `publicar_feed.py` nem no `feed_bot.json`: o `publicar_plataforma.py` passa a ler a nota da
coleção diretamente, a partir do nome que o feed já traz (`it["nota"]`).

## O que fica guardado por coleção

| Dado | Onde | De onde vem |
|---|---|---|
| Nota por mercado (até 8) | `feed_dia.scores_mercado` (jsonb `{"GB": 7.45, …}`) | nota: `score_gb … score_dk` |
| Procura por mercado (até 8) | `feed_dia.procura_mercado` (jsonb `{"GB": "ok", …}`, migração 0034) | corpo da nota: tabela dos mercados (ver mudança 5) |
| Faixa de preços da loja | `feed_dia.preco_min`, `preco_max`, `moeda` | nota: `preco_min`, `preco_max`, `moeda` |
| Página da loja na Meta | `feed_dia.meta_page_id` | nota: `meta_page_id`; sem ele, `base.json` (`colecoes`, `lojas_genericas`, `meta_pages`) |
| Dia da aprovação | `feed_dia.data_analise` | nota: `data` |
| Segunda verificação (24 h) | `feed_dia.data_confirmacao` | nota: `confirmada_em` |
| Código curto (link `/c/<id>`) | `feed_dia.id_curto` | sempre preenchido (ver mudança 2) |
| Fotos de referência reduzidas | `colecao_kit.fotos` (endereços no bucket `fotos`) | kit: `product_N` |
| Prompt para criativos | `colecao_kit.prompt_criativos` | kit: `1 - Creatives/Creative prompt.txt` |
| Prompt de vídeo | `colecao_kit.prompt_video` | kit: `2 - Video prompt.txt` |

Sem `meta_page_id`, a página esconde o botão "See their ads". Nunca é substituído por uma pesquisa pelo nome.

## Mudança 1: ler a nota da coleção e o `base.json`

Junta este bloco a `publicar_plataforma.py`, logo a seguir à função `caminho_foto(...)`. As funções são as mesmas
de `scripts/preencher_pagina_colecao.py` no repositório do site.

```python
# 2026-12-01: página da coleção (migração 0024). Campos que só existiam na nota da coleção.
MERCADOS_PAGINA = ("GB", "US", "CA", "DE", "DK", "FR", "IT", "ES")


def frontmatter(texto):
    """{chave: valor em texto} do bloco --- … --- do início da nota (só linhas "chave: valor" simples)."""
    m = re.match(r"^﻿?---\r?\n(.*?)\r?\n---", texto, re.S)
    if not m:
        return {}
    fm = {}
    for linha in m.group(1).splitlines():
        mm = re.match(r"^([a-z_0-9]+):\s*(.*?)\s*$", linha)
        if mm:
            v = mm.group(2)
            if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
                v = v[1:-1]
            fm[mm.group(1)] = v
    return fm


def _numero(v):
    try:
        x = float(str(v).strip().replace(",", "."))
    except (TypeError, ValueError):
        return None
    return x if x == x and abs(x) != float("inf") else None


def _data_iso(v):
    v = str(v or "").strip()
    return v if re.match(r"^\d{4}-\d{2}-\d{2}$", v) else None


def campos_da_nota(fm):
    """Colunas da 0024 em feed_dia a partir da nota; só as que têm valor válido."""
    out, scores = {}, {}
    for mk in MERCADOS_PAGINA:
        s = _numero(fm.get("score_" + mk.lower()))
        if s is not None and 0 <= s <= 10:
            scores[mk] = round(s, 2)
    if scores:
        out["scores_mercado"] = scores
    pmin, pmax = _numero(fm.get("preco_min")), _numero(fm.get("preco_max"))
    moeda = str(fm.get("moeda") or "").strip().upper()
    if pmin is not None and pmax is not None and 0 < pmin <= pmax and re.match(r"^[A-Z]{3}$", moeda):
        out.update(preco_min=pmin, preco_max=pmax, moeda=moeda)
    page = re.sub(r"\D", "", str(fm.get("meta_page_id") or ""))
    if 5 <= len(page) <= 20:
        out["meta_page_id"] = page
    if _data_iso(fm.get("data")):
        out["data_analise"] = _data_iso(fm.get("data"))
    if _data_iso(fm.get("confirmada_em")):
        out["data_confirmacao"] = _data_iso(fm.get("confirmada_em"))
    return out


def ler_nota(pasta, nome):
    """Frontmatter da nota "<pasta>/<nome>.md" (it["nota"] do feed), ou {}."""
    if not pasta or not nome:
        return {}
    try:
        with open(os.path.join(pasta, str(nome) + ".md"), encoding="utf-8") as f:
            return frontmatter(f.read(20000))
    except OSError:
        print(f"  aviso: nota não encontrada: {nome}")
        return {}


def _dominio(v):
    u = re.sub(r"^https?://", "", str(v or "").strip().lower())
    return re.sub(r"^www\.", "", u.split("/")[0].split("?")[0].split("#")[0])


def paginas_meta(caminho_base):
    """({link: page_id}, {domínio da loja: page_id}) do base.json (colecoes, lojas_genericas, meta_pages)."""
    por_link, por_loja = {}, {}
    try:
        with open(caminho_base, encoding="utf-8") as f:
            b = json.load(f)
    except (OSError, ValueError):
        return por_link, por_loja
    limpo = lambda v: (lambda x: x if 5 <= len(x) <= 20 else None)(re.sub(r"\D", "", str(v or "")))
    col = b.get("colecoes") or {}
    for link, c in (col.items() if isinstance(col, dict) else []):
        pg = limpo(isinstance(c, dict) and c.get("meta_page_id"))
        if pg:
            por_link[str(link).strip()] = pg
    for lj in b.get("lojas_genericas") or []:
        pg = limpo(isinstance(lj, dict) and lj.get("meta_page_id"))
        if pg and _dominio(lj.get("loja")):
            por_loja.setdefault(_dominio(lj.get("loja")), pg)
    mp = b.get("meta_pages") or {}
    for d, pg in (mp.items() if isinstance(mp, dict) else []):
        if limpo(pg) and _dominio(d):
            por_loja.setdefault(_dominio(d), limpo(pg))
    return por_link, por_loja


def codigo(it):
    """2026-12-01: código curto SEMPRE preenchido. Com link: o de sempre (publicar_feed.id_curto). Sem link
    (raro): um código estável a partir de loja + coleção, para a coleção ter página na mesma."""
    link = it.get("link") or it.get("link_colecao")
    if it.get("id_curto"):
        return it["id_curto"]
    if str(link or "").strip():
        return id_curto(link)
    return id_curto(f"sem-link/{it.get('loja') or ''}/{it.get('colecao') or ''}")
```

## Mudança 2: código curto sempre preenchido

Em `linha_feed(...)`, substitui a linha do `id_curto`:

```python
        "id_curto": it.get("id_curto") or id_curto(it.get("link") or it.get("link_colecao")),
```

por:

```python
        "id_curto": codigo(it),   # 2026-12-01: sempre preenchido (página da coleção)
```

Em `main()`, faz a mesma troca nas duas outras linhas que calculam o código:

- `nome = f"{raiz} {it.get('id_curto') or id_curto(...) or i}{ext}"` passa a `nome = f"{raiz} {codigo(it)}{ext}"`;
- `chave_foto = it.get("id_curto") or id_curto(...) or f"o{i}"` passa a `chave_foto = codigo(it)`.

## Mudança 3: fotos e prompts do kit, e dados da nota, em cada publicação

### 3a. Dois métodos novos na classe `Cliente`

Põe-nos a seguir a `enviar_foto`:

```python
    def kit_da_pagina(self, idc):
        """2026-12-01: fotos que a coleção já tem em colecao_kit (para reutilizar o token), ou []."""
        if self.dry_run:
            return []
        try:
            linhas = json.loads(self._pedido("GET", f"/rest/v1/colecao_kit?id_curto=eq.{urllib.parse.quote(idc)}&select=fotos",
                                             None, {}, f"ler colecao_kit {idc}") or b"[]")
        except (ValueError, TypeError, SystemExit):
            return []
        return (linhas[0].get("fotos") or []) if linhas else []

    def enviar_pagina(self, caminho_zip, idc, lado=1000):
        """2026-12-01: página da coleção. Todas as fotos product_N do kit, reduzidas (lado maior <= 1000 px, JPEG),
        para fotos/kit/<id>-<token>-<n>.jpg (token aleatório, reutilizado), e os dois prompts → colecao_kit.
        Um erro aqui nunca impede a publicação do dia: fica um aviso."""
        import zipfile, io
        try:
            from PIL import Image
            z = zipfile.ZipFile(caminho_zip)
            nomes = z.namelist()
            produtos = sorted((int(m.group(1)), n) for n in nomes
                              for m in [re.search(r"produ(?:ct|to)_(\d+)\.(?:jpe?g|png|webp)$", n, re.I)] if m)
            fotos = []
            for _, n in produtos:
                im = Image.open(io.BytesIO(z.read(n))); im.thumbnail((lado, lado))
                b = io.BytesIO(); im.convert("RGB").save(b, "JPEG", quality=78, optimize=True, progressive=True)
                fotos.append(b.getvalue())
            ler = lambda fim: next((z.read(n).decode("utf-8", "replace").strip() or None
                                    for n in nomes if os.path.basename(n).lower().endswith(fim)), None)
            criativos, video = ler("creative prompt.txt"), ler("video prompt.txt")
        except Exception as e:   # zip estragado, sem Pillow, foto ilegível…
            print(f"  aviso: página da coleção {idc} sem fotos/prompts do kit ({e})")
            return
        m = next((re.search(r"/fotos/kit/[A-Z2-9]{6}-([0-9a-f]{32})-\d+\.jpg$", u) for u in self.kit_da_pagina(idc)), None)
        token = m.group(1) if m else novo_token()
        urls = []
        for i, dados in enumerate(fotos, 1):
            caminho = f"kit/{idc}-{token}-{i}.jpg"
            if not self.dry_run:
                self._pedido("POST", "/storage/v1/object/fotos/" + urllib.parse.quote(caminho), dados,
                             {"Content-Type": "image/jpeg", "x-upsert": "true", "Cache-Control": "max-age=31536000"}, f"foto {caminho}")
            urls.append(f"{self.url}/storage/v1/object/public/fotos/{caminho}")
        linha = {"id_curto": idc, "fotos": urls, "prompt_criativos": criativos, "prompt_video": video,
                 "atualizado_em": dt.datetime.now(dt.timezone.utc).isoformat()}
        if self.dry_run:
            print(f"  [dry-run] página {idc}: {len(urls)} fotos, prompts {'sim' if criativos else 'não'}/{'sim' if video else 'não'}")
            return
        self._pedido("POST", "/rest/v1/colecao_kit?on_conflict=id_curto", json.dumps(linha).encode("utf-8"),
                     {"Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal"}, f"colecao_kit {idc}")
```

> Confirma que o `_pedido` da classe aceita `(metodo, caminho, corpo, cabecalhos, contexto)`, pela ordem usada em
> `enviar_foto`. Se a assinatura for outra, ajusta só as chamadas acima. O id curto só tem letras e algarismos
> seguros, por isso o caminho não precisa de mais escapes.

### 3b. Novos argumentos em `main()`

Junta-os a seguir a `--zips-dir`:

```python
    p.add_argument("--notas-dir", help="pasta das notas das coleções (por defeito: <zips-dir>/Coleções)")
    p.add_argument("--base", help="base.json da rotina, para o id da página Meta (por defeito: ao lado do feed)")
```

Depois de `base_zips = ...`, acrescenta:

```python
    notas_dir = a.notas_dir or os.path.join(base_zips, "Coleções")
    pg_link, pg_loja = paginas_meta(a.base or os.path.join(os.path.dirname(os.path.abspath(a.feed)), "base.json"))
```

### 3c. Dentro do ciclo `for i, it in enumerate(itens, start=1):`

Logo a seguir a `foto_url = cli.enviar_foto(...)`, ainda dentro do `if os.path.isfile(caminho):`, acrescenta:

```python
                cli.enviar_pagina(caminho, codigo(it))   # 2026-12-01: fotos e prompts da página da coleção
```

Logo a seguir a `linha = linha_feed(dia, i, it, zip_path)`, acrescenta:

```python
        # 2026-12-01: página da coleção — dados da nota (nota por mercado, preços, página Meta, datas)
        extra = campos_da_nota(ler_nota(notas_dir, it.get("nota")))
        if "meta_page_id" not in extra:
            link = str(it.get("link") or it.get("link_colecao") or "").strip()
            pg = pg_link.get(link) or pg_loja.get(_dominio(it.get("loja"))) or pg_loja.get(_dominio(link))
            if pg:
                extra["meta_page_id"] = pg
        linha.update(extra)
```

Uma coleção retirada depois (`--retirar`) nunca mostra a página: a área de membros esconde-a.

### 3d. Colunas novas no plano B do upsert

No `except SystemExit:` do upsert de `feed_dia`, junta as colunas novas ao tuplo `novas` e à mensagem:

```python
        novas = ("porque_funciona", "imagem_url", "trends_total",
                 "scores_mercado", "preco_min", "preco_max", "moeda", "meta_page_id", "data_analise", "data_confirmacao")
```

Assim, se um dia a migração 0024 não estiver aplicada numa base de testes, a publicação do dia segue sem estes campos.

### 3e. Correção de 2026-12-01: enviar as linhas agrupadas pelas colunas que têm

**O que falhou.** A 1 de dezembro as 3 coleções do dia chegaram à área de membros sem foto, sem a frase "why it's
working" e sem os dados da página. As fotos estavam no bucket `fotos`; o que faltou foi o endereço em
`feed_dia.imagem_url`.

**Porquê.** O `campos_da_nota` só devolve as colunas que têm valor. Nesse dia só uma das três notas tinha
`confirmada_em`, por isso só uma linha levava `data_confirmacao`. O PostgREST recusa um envio em que as linhas não
têm todas as mesmas chaves ("All object keys must match"). O plano B do `except SystemExit:` repetiu o envio sem as
colunas novas, e com isso tirou também `imagem_url`, `porque_funciona` e `trends_total`. O script acabou com código 0
e um aviso.

**Correção.** Não se pode igualar as chaves com `None`: com `resolution=merge-duplicates` isso apagava o valor que a
linha já tem (por exemplo a foto de uma linha republicada sem zip). Em vez disso, envia um pedido por cada conjunto
de chaves. Junta esta função ao lado de `campos_da_nota`:

```python
def por_chaves(linhas):
    """2026-12-01: grupos de linhas com exatamente as mesmas chaves (o PostgREST recusa chaves diferentes num envio)."""
    grupos = {}
    for l in linhas:
        grupos.setdefault(tuple(sorted(l)), []).append(l)
    return list(grupos.values())
```

E troca o bloco do upsert de `feed_dia` por:

```python
    try:
        for grupo in por_chaves(linhas):
            cli.upsert("feed_dia", grupo, "dia,ordem")
    except SystemExit:
        # 2026-11-11: se uma coluna nova ainda não existir na base, tenta sem as colunas novas
        novas = ("porque_funciona", "imagem_url", "trends_total",
                 "scores_mercado", "preco_min", "preco_max", "moeda", "meta_page_id", "data_analise", "data_confirmacao")
        if a.dry_run or not any(k in l for l in linhas for k in novas):
            raise
        print("  AVISO GRAVE: upsert falhou; a repetir sem as colunas novas. As coleções de hoje ficam SEM FOTO, sem frase"
              " e sem dados da página até alguém corrigir: regista no Diário e avisa.")
        for grupo in por_chaves([{k: v for k, v in l.items() if k not in novas} for l in linhas]):
            cli.upsert("feed_dia", grupo, "dia,ordem")
```

Junta um teste a `_dados/tests/test_publicar_plataforma.py`: três linhas em que só uma tem `data_confirmacao` dão
dois grupos, e dentro de cada grupo todas as linhas têm as mesmas chaves.

**Verificação no fim de cada publicação** (junta ao passo da plataforma em `passos_extra.md`): depois de publicar, a
rotina confirma que nenhuma linha do dia com kit ficou sem foto. Se a consulta devolver linhas, a publicação não está
boa, mesmo com código 0:

```sql
select ordem, id_curto from feed_dia
where dia = (select max(dia) from feed_dia) and kit_pronto and imagem_url is null;
```

## Mudança 4: guardar sempre o id da página da loja na Meta

Hoje só cerca de um terço das notas tem `meta_page_id`. A rotina já obtém este número quando abre a Ad Library
(ver `passos_extra.md`, secção X, passo 2: extrator `__w`/`__day` ou o `view_all_page_id=` do URL), mas só o guarda
quando usa o conector MetaAds.

Junta esta regra ao texto da rotina (`prompt_rotina_v7.txt`), no passo em que escreve a nota de uma coleção 🟢 ou 🟡:

> **meta_page_id (obrigatório desde 2026-12-01).** Em cada coleção 🟢 ou 🟡, escreve no frontmatter da nota
> `meta_page_id: "<algarismos>"`: o id da página da loja na Meta, tirado da Ad Library (campo da página no extrator
> `__w`/`__day`, ou o número em `view_all_page_id=` do URL). Guarda o mesmo número em `base.json` →
> `colecoes[link].meta_page_id` e, se a loja estiver em `lojas_genericas`, no `meta_page_id` dela. Se a loja só
> anuncia no Google, deixa o campo vazio. Nunca escrevas o nome da página nem um link de pesquisa: só os algarismos.

A área de membros constrói o link assim:
`https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=<id>&search_type=page&media_type=all`

## Mudança 5 (2026-12-06): procura por mercado, para a coluna "Demand"

A tabela "Markets" da página da coleção ganhou a coluna "Demand" (Confirmed / Weak / Not found por país). O dado
vem de `feed_dia.procura_mercado` (migração `supabase/migrations/0034_procura_mercado.sql`), um objeto
`{"GB": "ok", "DK": "fraco", "FR": "sem"}`:

| Na nota | Na coluna | Na página |
|---|---|---|
| ✅ | `ok` | Confirmed |
| ⚠️ | `fraco` | Weak |
| ❌ | `sem` | Not found |
| sem dados, célula vazia | o país não entra no objeto | — Not measured (a cinzento) |

A origem é a tabela `| País | Score | Trends | Anúncios da coleção lá | 🟢? |` do corpo da nota da coleção: a mesma
que o `score.py` lê em `tabela_mercados_da_nota` e que tem os estados do `mercados_<ID>.json` da análise. O estado é
o primeiro símbolo da coluna "Trends". O `mercados_<ID>.json` não serve de origem: tem o código de trabalho do
analista, não o `id_curto`, e não fica numa pasta fixa.

**Ordem: primeiro aplicar a migração 0034, só depois mudar a rotina.** Se a coluna ainda não existir, o upsert do
dia cai no plano B (mudança 3d) e a publicação segue sem nenhuma das colunas novas desse dia.

Enquanto esta mudança não estiver aplicada, as coleções novas chegam sem `procura_mercado` e a página mostra a
tabela como antes (Market · Score · Ads there). Nada parte.

### 5a. Ler a tabela da nota

Em `_dados/publicar_plataforma.py`, logo a seguir à função `ler_nota(...)`. As funções são as mesmas de
`scripts/preencher_pagina_colecao.py`. O `ler_nota` fica como está: só lê os primeiros 20 000 caracteres, e a tabela
está no corpo, por isso esta função lê a nota inteira.

```python
# 2026-12-06: procura por mercado (migração 0034), para a coluna "Demand" da página da coleção.
PROCURA = {"✅": "ok", "⚠": "fraco", "❌": "sem"}
PROCURA_RE = re.compile(r"^\|\s*(" + "|".join(MERCADOS_PAGINA) + r")\s*\|\s*[0-9.,]+\s*\|\s*([^|]*)\|", re.M)


def procura_da_nota(texto):
    """{"GB": "ok", "DK": "fraco", ...} da tabela "País | Score | Trends | …" do corpo da nota. Um mercado sem
    estado legível fica de fora: nunca passa a "sem"."""
    out = {}
    for m in PROCURA_RE.finditer(texto or ""):
        estado = PROCURA.get(m.group(2).strip()[:1])
        if estado and m.group(1) not in out:
            out[m.group(1)] = estado
    return out


def ler_procura(pasta, nome):
    """Procura por mercado da nota "<pasta>/<nome>.md" (it["nota"] do feed), ou {}."""
    if not pasta or not nome:
        return {}
    try:
        with open(os.path.join(pasta, str(nome) + ".md"), encoding="utf-8") as f:
            return procura_da_nota(f.read())
    except OSError:
        return {}
```

### 5b. Juntar o campo à linha do dia

Dentro do ciclo `for i, it in enumerate(itens, start=1):`, logo a seguir a `linha.update(extra)`:

```python
        # 2026-12-06: procura por mercado (coluna "Demand"); sem tabela na nota o campo não vai
        procura = ler_procura(notas_dir, it.get("nota"))
        if procura:
            linha["procura_mercado"] = procura
```

O envio já é feito por grupos de chaves (2026-12-02), por isso uma coleção sem este campo não estraga as outras.

### 5c. Plano B do upsert

Junta `"procura_mercado"` ao tuplo `novas` (mudança 3d).

### 5d. Regra no texto da rotina

A tabela dos mercados já é escrita em todas as notas desde a v7. Para o dado nunca faltar, junta ao
`prompt_rotina_v7.txt`, no passo em que escreve a nota:

> **Tabela dos mercados (lida pela plataforma desde 2026-12-06).** A tabela `| País | Score | Trends | Anúncios da
> coleção lá | 🟢? |` tem uma linha por cada país medido, com o código do país (GB, US, CA, DE, DK, FR, IT, ES) na
> primeira coluna, a nota na segunda e a célula "Trends" a **começar** por ✅, ⚠️ ou ❌ (o mesmo estado do
> `mercados_<ID>.json`). País sem medição: escreve "sem dados", sem símbolo.

### Coleções já publicadas

`python scripts\preencher_pagina_colecao.py --url <...> --key-file "<...>" --vault "<Product Research>" --sem-kits`
mostra o que faria; com `--aplicar` escreve. Corre-o depois de aplicar a 0034: sem a coluna, o script avisa e
escreve só os outros campos. Em 2026-12-06, 133 das 161 notas com link tinham a tabela (as 28 sem
ela são de outubro, metodologias v5 e v6): essas coleções ficam sem a coluna "Demand".

### Confirmar

```sql
select id_curto, procura_mercado from feed_dia where dia = (select max(dia) from feed_dia) order by ordem;
```

## Como testar depois de aplicar

1. `python publicar_plataforma.py --feed feed_bot.json --url <...> --zips-dir "<Product Research>" --dry-run`
   deve mostrar, por coleção, a linha `[dry-run] página <ID>: N fotos, prompts sim/sim`, sem erros.
2. Na próxima publicação real, confirma no Supabase (SQL editor):
   ```sql
   select f.id_curto, f.scores_mercado is not null as notas, f.meta_page_id is not null as pagina_meta,
          f.data_confirmacao, cardinality(k.fotos) as fotos, k.prompt_video is not null as prompt_video
   from feed_dia f left join colecao_kit k using (id_curto)
   where f.dia = (select max(dia) from feed_dia) order by f.ordem;
   ```
3. Abre uma coleção do dia na área de membros (`provendrop.com/app.html?c=<ID>`) e confirma que aparecem a galeria,
   os prompts e as notas por mercado.

Enquanto as mudanças não estiverem aplicadas, as coleções novas também podem ser preenchidas no fim de cada dia com:
`python scripts\preencher_pagina_colecao.py --url <...> --key-file "<...>" --vault "<Product Research>" --aplicar`.
O script pode correr mais do que uma vez sem estragar nada.
