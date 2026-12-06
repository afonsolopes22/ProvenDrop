#!/usr/bin/env python3
r"""
Preenche os dados da página de cada coleção (migração 0024) para as coleções já publicadas (2026-12-01).

Para cada coleção de feed_dia:
  1. id_curto: as linhas sem código ganham o mesmo código que a rotina daria (publicar_feed.id_curto, a partir do
     link da coleção), para todas terem página (app.html?c=<id>).
  2. Da nota da coleção no vault (pasta "Coleções", ligada pelo link_colecao): nota por mercado (score_gb … score_dk),
     procura por mercado (tabela "País | Score | Trends" do corpo: ✅/⚠️/❌ → procura_mercado, migração 0034), faixa de preços (preco_min, preco_max, moeda), meta_page_id, data (data_analise) e confirmada_em (data_confirmacao).
     Sem meta_page_id na nota, usa o da loja no base.json da rotina (colecoes, lojas_genericas, meta_pages).
     Só escreve campos com valor; nunca apaga o que já lá está.
  3. Do kit (o mesmo zip do bucket privado "kits" que os membros descarregam): todas as fotos product_N reduzidas
     (lado maior <= --lado, JPEG) para o bucket público "fotos", com nome impossível de adivinhar
     (kit/<id>-<token>-<n>.jpg; o token é reutilizado se a coleção já tiver fotos), e os dois prompts
     ("Creative prompt.txt" e "Video prompt.txt") → tabela colecao_kit.
Coleções retiradas (retirada = true) não recebem fotos nem prompts.

Por omissão NÃO muda nada: mostra o que faria. Para executar: --aplicar. Pode correr-se outra vez (substitui).
Precisa de Pillow para reduzir as fotos. Nunca imprime a chave.

Uso:
  python scripts\preencher_pagina_colecao.py --url https://<ref>.supabase.co --key-file "<ficheiro com a service role key>" \
      --vault "<...\Obsidian Vault\Product Research>" [--so <ID>] [--sem-kits] [--aplicar]

Códigos de saída: 0 ok · 1 erro do servidor · 2 argumentos · 3 rede · 4 credenciais · 5 alguma coleção falhou.
"""
import argparse
import hashlib
import io
import json
import os
import re
import secrets
import sys
import urllib.error
import urllib.parse
import urllib.request
import zipfile

EXIT_OK, EXIT_SERVER, EXIT_USO, EXIT_REDE, EXIT_CREDENCIAIS, EXIT_PARCIAL = 0, 1, 2, 3, 4, 5
TIMEOUT = 120
ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"   # o mesmo de publicar_feed.py e _shared/codigo.ts (sem 0/O/1/I)
ID_RE = re.compile(r"^[A-HJ-NP-Z2-9]{6}$")
MERCADOS = ("GB", "US", "CA", "DE", "DK", "FR", "IT", "ES")
PROCURA = {"✅": "ok", "⚠": "fraco", "❌": "sem"}   # estado da procura na nota → valor em feed_dia.procura_mercado (0034)
PROCURA_RE = re.compile(r"^\|\s*(" + "|".join(MERCADOS) + r")\s*\|\s*[0-9.,]+\s*\|\s*([^|]*)\|", re.M)
TOKEN_RE = re.compile(r"/fotos/kit/[A-Z2-9]{6}-([0-9a-f]{32})-\d+\.jpg$")


def falhar(codigo, msg):
    print(f"ERRO: {msg}", file=sys.stderr)
    sys.exit(codigo)


# ── iguais aos da rotina (publicar_feed.py) ───────────────────────────────────────────────────────────────────────
def id_curto(link):
    """Id estável de 6 caracteres por coleção (cópia exata de publicar_feed.id_curto)."""
    u = str(link or "").strip().lower().split("#")[0].split("?")[0]
    u = re.sub(r"^https?://", "", u)
    u = re.sub(r"^www\.", "", u).rstrip("/")
    if not u:
        return None
    h = hashlib.sha256(("https://" + u).encode("utf-8")).digest()
    return "".join(ALFABETO[b % 32] for b in h[:6])


# ── nota da coleção ───────────────────────────────────────────────────────────────────────────────────────────────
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


def numero(v):
    try:
        x = float(str(v).strip().replace(",", "."))
    except (TypeError, ValueError):
        return None
    return x if x == x and abs(x) != float("inf") else None


def data_iso(v):
    v = str(v or "").strip()
    return v if re.match(r"^\d{4}-\d{2}-\d{2}$", v) else None


def procura_da_nota(texto):
    """{"GB": "ok", "DK": "fraco", ...}: estado da procura em cada mercado, da tabela "País | Score | Trends | …" do
    corpo da nota (a mesma que score.py lê em tabela_mercados_da_nota). ✅ → ok, ⚠️ → fraco, ❌ → sem. Um mercado
    sem estado legível (sem dados, célula vazia) fica de fora: nunca passa a "sem"."""
    out = {}
    for m in PROCURA_RE.finditer(texto or ""):
        estado = PROCURA.get(m.group(2).strip()[:1])
        if estado and m.group(1) not in out:
            out[m.group(1)] = estado
    return out


def campos_da_nota(fm):
    """Colunas novas de feed_dia (0024 e 0034) a partir da nota; só as que têm valor."""
    out = {}
    if isinstance(fm.get("__procura__"), dict) and fm["__procura__"]:   # posto por ler_notas (corpo da nota)
        out["procura_mercado"] = fm["__procura__"]
    scores = {}
    for mk in MERCADOS:
        s = numero(fm.get("score_" + mk.lower()))
        if s is not None and 0 <= s <= 10:
            scores[mk] = round(s, 2)
    if scores:
        out["scores_mercado"] = scores
    pmin, pmax = numero(fm.get("preco_min")), numero(fm.get("preco_max"))
    moeda = str(fm.get("moeda") or "").strip().upper()
    if pmin is not None and pmax is not None and 0 < pmin <= pmax and re.match(r"^[A-Z]{3}$", moeda):
        out.update(preco_min=pmin, preco_max=pmax, moeda=moeda)
    page = re.sub(r"\D", "", str(fm.get("meta_page_id") or ""))
    if 5 <= len(page) <= 20:
        out["meta_page_id"] = page
    if data_iso(fm.get("data")):
        out["data_analise"] = data_iso(fm.get("data"))
    if data_iso(fm.get("confirmada_em")):
        out["data_confirmacao"] = data_iso(fm.get("confirmada_em"))
    return out


def dominio(v):
    u = re.sub(r"^https?://", "", str(v or "").strip().lower())
    return re.sub(r"^www\.", "", u.split("/")[0].split("?")[0].split("#")[0])


def paginas_meta(caminho_base):
    """({id_curto: page_id}, {domínio da loja: page_id}) do base.json da rotina (colecoes, lojas_genericas, meta_pages).
    O id da página da loja na Meta é da loja, por isso serve a qualquer coleção dessa loja."""
    por_id, por_loja = {}, {}
    try:
        with open(caminho_base, encoding="utf-8") as f:
            b = json.load(f)
    except (OSError, ValueError):
        return por_id, por_loja
    limpo = lambda v: (lambda x: x if 5 <= len(x) <= 20 else None)(re.sub(r"\D", "", str(v or "")))
    col = b.get("colecoes") or {}
    for link, c in (col.items() if isinstance(col, dict) else []):
        pg = limpo(isinstance(c, dict) and c.get("meta_page_id"))
        if pg and id_curto(link):
            por_id[id_curto(link)] = pg
    for lj in b.get("lojas_genericas") or []:
        pg = limpo(isinstance(lj, dict) and lj.get("meta_page_id"))
        if pg and dominio(lj.get("loja")):
            por_loja.setdefault(dominio(lj.get("loja")), pg)
    mp = b.get("meta_pages") or {}
    for d, pg in (mp.items() if isinstance(mp, dict) else []):
        if limpo(pg) and dominio(d):
            por_loja.setdefault(dominio(d), limpo(pg))
    return por_id, por_loja


def ler_notas(pasta):
    """{id_curto: frontmatter} das notas da pasta; com várias notas da mesma coleção fica a de data mais recente."""
    notas = {}
    for f in sorted(os.listdir(pasta)):
        if not f.lower().endswith(".md"):
            continue
        try:
            with open(os.path.join(pasta, f), encoding="utf-8") as fh:
                texto = fh.read()
            fm = frontmatter(texto[:20000])
            fm["__procura__"] = procura_da_nota(texto)   # a tabela dos mercados está no corpo, depois do frontmatter
        except OSError:
            continue
        idc = id_curto(fm.get("link_colecao"))
        if idc and (idc not in notas or (fm.get("data") or "") >= (notas[idc].get("data") or "")):
            notas[idc] = fm
    return notas


# ── kit ───────────────────────────────────────────────────────────────────────────────────────────────────────────
def conteudo_do_kit(dados_zip, lado=1000):
    """(fotos JPEG reduzidas por ordem de N, prompt de criativos, prompt de vídeo) de um kit."""
    from PIL import Image   # só aqui: o resto do script funciona sem Pillow (--sem-kits)
    z = zipfile.ZipFile(io.BytesIO(dados_zip))
    fotos, criativos, video = [], None, None
    nomes = z.namelist()
    produtos = []
    for n in nomes:
        m = re.search(r"produ(?:ct|to)_(\d+)\.(?:jpe?g|png|webp)$", n, re.I)
        if m:
            produtos.append((int(m.group(1)), n))
    for _, n in sorted(produtos):
        im = Image.open(io.BytesIO(z.read(n)))
        im.thumbnail((lado, lado))
        b = io.BytesIO()
        im.convert("RGB").save(b, "JPEG", quality=78, optimize=True, progressive=True)
        fotos.append(b.getvalue())
    for n in nomes:
        base = os.path.basename(n).lower()
        if base.endswith("creative prompt.txt"):
            criativos = z.read(n).decode("utf-8", "replace").strip() or None
        elif base.endswith("video prompt.txt"):
            video = z.read(n).decode("utf-8", "replace").strip() or None
    return fotos, criativos, video


def token_de(fotos):
    for u in fotos or []:
        m = TOKEN_RE.search(str(u))
        if m:
            return m.group(1)
    return None


# ── Supabase ──────────────────────────────────────────────────────────────────────────────────────────────────────
def ler_chave(caminho):
    try:
        with open(caminho, encoding="utf-8") as f:
            chave = f.readline().strip()
    except OSError as e:
        falhar(EXIT_USO, f"não foi possível ler o ficheiro da chave: {e}")
    if len(chave) < 20:
        falhar(EXIT_USO, "ficheiro da chave vazio ou inválido")
    return chave


class Cliente:
    def __init__(self, url, chave, aplicar):
        self.url, self._chave, self.aplicar = url.rstrip("/"), chave, aplicar

    def pedido(self, metodo, caminho, corpo=None, cabecalhos=None, contexto=""):
        h = {"apikey": self._chave, "Authorization": f"Bearer {self._chave}"}
        h.update(cabecalhos or {})
        req = urllib.request.Request(self.url + caminho, data=corpo, method=metodo, headers=h)
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            detalhe = e.read(300).decode("utf-8", "replace") if e.fp else ""
            if e.code in (401, 403):
                falhar(EXIT_CREDENCIAIS, f"{contexto}: credenciais recusadas ({e.code})")
            raise RuntimeError(f"{contexto}: HTTP {e.code} {detalhe}")
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            falhar(EXIT_REDE, f"{contexto}: sem ligação ({getattr(e, 'reason', e)})")

    def json(self, caminho, contexto):
        return json.loads(self.pedido("GET", caminho, contexto=contexto) or b"[]")

    def patch(self, filtro, campos, contexto):
        if self.aplicar:
            self.pedido("PATCH", f"/rest/v1/feed_dia?{filtro}", json.dumps(campos).encode("utf-8"),
                        {"Content-Type": "application/json", "Prefer": "return=minimal"}, contexto)

    def upload_foto(self, caminho, dados):
        if self.aplicar:
            self.pedido("POST", "/storage/v1/object/fotos/" + urllib.parse.quote(caminho), dados,
                        {"Content-Type": "image/jpeg", "x-upsert": "true", "Cache-Control": "max-age=31536000"}, f"foto {caminho}")
        return f"{self.url}/storage/v1/object/public/fotos/{caminho}"

    def guardar_kit(self, linha):
        if self.aplicar:
            self.pedido("POST", "/rest/v1/colecao_kit?on_conflict=id_curto", json.dumps(linha).encode("utf-8"),
                        {"Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal"},
                        f"colecao_kit {linha['id_curto']}")


def gravar_nota(cli, idc, campos):
    """Escreve os campos da nota em feed_dia. Se a coluna procura_mercado ainda não existir (migração 0034 por
    aplicar), repete sem ela, para os outros campos não ficarem por escrever. Devolve os campos que seguiram."""
    try:
        cli.patch(f"id_curto=eq.{idc}", campos, f"nota {idc}")
        return campos
    except RuntimeError as e:
        if "procura_mercado" not in campos or "procura_mercado" not in str(e):
            raise
    resto = {k: v for k, v in campos.items() if k != "procura_mercado"}
    print(f"  aviso: {idc} sem procura_mercado (a coluna não existe: aplica a migração 0034 e corre outra vez)")
    if resto:
        cli.patch(f"id_curto=eq.{idc}", resto, f"nota {idc}")
    return resto


def main():
    p = argparse.ArgumentParser(description="Preenche os dados da página de cada coleção (0024).")
    p.add_argument("--url", required=True)
    p.add_argument("--key-file", required=True, help="service role key (1.ª linha), fora do repo")
    p.add_argument("--vault", required=True, help="raiz 'Product Research' do vault (tem a pasta 'Coleções')")
    p.add_argument("--so", help="só esta coleção (id_curto)")
    p.add_argument("--sem-kits", action="store_true", help="não mexer em fotos nem prompts (só notas e códigos)")
    p.add_argument("--lado", type=int, default=1000, help="lado maior das fotos reduzidas, em píxeis (por omissão 1000)")
    p.add_argument("--aplicar", action="store_true", help="escrever de facto (sem isto só mostra)")
    a = p.parse_args()
    if not re.match(r"^https://[a-z0-9-]+\.supabase\.(co|in)/?$", a.url.strip(), re.I):
        falhar(EXIT_USO, "--url deve ser https://<project-ref>.supabase.co")
    pasta_notas = os.path.join(a.vault, "Coleções")
    if not os.path.isdir(pasta_notas):
        falhar(EXIT_USO, f"pasta não encontrada: {pasta_notas}")
    so = (a.so or "").strip().upper() or None
    if so and not ID_RE.match(so):
        falhar(EXIT_USO, "--so deve ser um id_curto de 6 caracteres")

    cli = Cliente(a.url.strip(), ler_chave(a.key_file), a.aplicar)
    pre = "" if a.aplicar else "[simulação] "
    linhas = cli.json("/rest/v1/feed_dia?select=dia,ordem,id_curto,link_colecao,loja,zip_path,retirada&order=dia.desc,ordem", "ler feed_dia")
    falhas = 0

    # 1. códigos curtos em falta
    novos = 0
    for l in linhas:
        if not l.get("id_curto") and l.get("link_colecao"):
            idc = id_curto(l["link_colecao"])
            if idc:
                l["id_curto"] = idc
                novos += 1
                cli.patch(f"dia=eq.{l['dia']}&ordem=eq.{l['ordem']}&id_curto=is.null", {"id_curto": idc}, f"id_curto {l['dia']}/{l['ordem']}")
    print(f"{pre}Códigos curtos novos: {novos}.")

    # uma entrada por coleção: a linha mais recente (o kit desse envio)
    colecoes = {}
    for l in linhas:
        idc = l.get("id_curto")
        if idc and ID_RE.match(idc) and idc not in colecoes and (not so or idc == so):
            colecoes[idc] = l
    retiradas = {l["id_curto"] for l in linhas if l.get("id_curto") and l.get("retirada") is True}

    # 2. dados da nota
    notas = ler_notas(pasta_notas)
    pg_id, pg_loja = paginas_meta(os.path.join(a.vault, "_dados", "base.json"))
    com_nota = 0
    for idc, l in colecoes.items():
        fm = notas.get(idc)
        campos = campos_da_nota(fm) if fm else {}
        if "meta_page_id" not in campos:
            pg = pg_id.get(idc) or pg_loja.get(dominio(l.get("loja"))) or pg_loja.get(dominio(l.get("link_colecao")))
            if pg:
                campos["meta_page_id"] = pg
        if not campos:
            print(f"  {idc}  sem nota ou sem dados novos na nota")
            continue
        com_nota += 1
        try:
            campos = gravar_nota(cli, idc, campos)
            print(f"  {pre}{idc}  nota: {', '.join(sorted(campos))}")
        except RuntimeError as e:
            falhas += 1
            print(f"  FALHOU {idc}: {e}")
    print(f"{pre}Coleções com dados da nota: {com_nota} de {len(colecoes)}.")

    # 3. fotos e prompts do kit
    if not a.sem_kits:
        existentes = {r["id_curto"]: r.get("fotos") or [] for r in cli.json("/rest/v1/colecao_kit?select=id_curto,fotos", "ler colecao_kit")}
        feitos = 0
        for idc, l in colecoes.items():
            if idc in retiradas or not l.get("zip_path"):
                continue
            try:
                dados = cli.pedido("GET", "/storage/v1/object/kits/" + urllib.parse.quote(l["zip_path"]), contexto=f"kit {idc}")
                fotos, criativos, video = conteudo_do_kit(dados, a.lado)
                token = token_de(existentes.get(idc)) or secrets.token_hex(16)
                urls = [cli.upload_foto(f"kit/{idc}-{token}-{i}.jpg", f) for i, f in enumerate(fotos, 1)]
                cli.guardar_kit({"id_curto": idc, "fotos": urls, "prompt_criativos": criativos, "prompt_video": video,
                                 "atualizado_em": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat()})
                feitos += 1
                print(f"  {pre}{idc}  kit: {len(urls)} fotos ({sum(map(len, fotos)) // 1024} KB), "
                      f"prompt de criativos {'sim' if criativos else 'não'}, de vídeo {'sim' if video else 'não'}")
            except (RuntimeError, zipfile.BadZipFile, OSError) as e:
                falhas += 1
                print(f"  FALHOU {idc}: {e}")
        print(f"{pre}Kits lidos: {feitos}.")
    return EXIT_PARCIAL if falhas else EXIT_OK


if __name__ == "__main__":
    sys.exit(main())
