"""Publish a blog article from a Markdown draft.

    python scripts/novo_artigo.py blog/rascunhos/<name>.md

The draft starts with a short header, then the text in Markdown:

    ---
    title: How we validate a product in 8 markets
    description: One or two sentences. Shown in Google, on social cards and in the blog list.
    date: 2026-11-29          (optional; default today)
    slug: validate-a-product  (optional; default made from the file name)
    sample: yes               (optional; adds the free sample form at the end of the article)
    ---
    The article text in Markdown...

What it does:
  1. builds blog/<slug>/index.html from blog/_modelo.html (title, date, reading time, SEO tags, schema.org Article);
  2. records the article in blog/artigos.json;
  3. rewrites the list in blog/index.html (newest first) and the blog entries in sitemap.xml.
Running it again for the same slug updates the article (it keeps the first publication date unless the header
gives another one). Only the Python standard library is needed. Nothing is published until you commit and push.
"""
import datetime as dt
import html
import io
import json
import os
import re
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://provendrop.com"
MESES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
         "November", "December"]


def ler(caminho):
    return io.open(caminho, encoding="utf-8").read()


def gravar(caminho, texto):
    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    io.open(caminho, "w", encoding="utf-8", newline="\n").write(texto)


def falhar(msg):
    print("ERRO: " + msg)
    sys.exit(1)


# ---------- draft header ----------
def separar(texto):
    texto = texto.lstrip("﻿")
    m = re.match(r"^---[ \t]*\r?\n(.*?)\r?\n---[ \t]*\r?\n(.*)$", texto, re.S)
    if not m:
        falhar("o rascunho tem de começar com o cabeçalho entre linhas '---' (title, description).")
    meta = {}
    for linha in m.group(1).splitlines():
        if not linha.strip() or linha.lstrip().startswith("#"):
            continue
        if ":" not in linha:
            falhar("linha do cabeçalho sem ':' -> " + linha)
        k, v = linha.split(":", 1)
        v = v.strip()
        if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
            v = v[1:-1]
        meta[k.strip().lower()] = v
    return meta, m.group(2)


def slugificar(s):
    import unicodedata
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


# ---------- Markdown -> HTML (headings, paragraphs, lists, quotes, code, links, images, bold, italic, rules) ----------
URL_MD = r"((?:[^()\s]|\([^()\s]*\))+)"   # a link address, with at most one level of (...) inside


def url_segura(u):
    u = html.unescape(u).strip()
    if re.match(r"^(https?://|mailto:|/|#|\./|\.\./)", u) or re.match(r"^[\w\-./]+(#[\w\-]*)?$", u):
        return html.escape(u, quote=True)
    return None


def inline(t):
    t = html.escape(t, quote=False)
    guardados = []

    def guardar(h):
        guardados.append(h)
        return "\x00%d\x00" % (len(guardados) - 1)

    t = re.sub(r"`([^`]+)`", lambda m: guardar("<code>%s</code>" % m.group(1)), t)

    def imagem(m):
        u = url_segura(m.group(2))
        if not u:
            return m.group(0)
        alt = html.escape(html.unescape(m.group(1)), quote=True)
        return guardar('<img src="%s" alt="%s" loading="lazy">' % (u, alt))
    t = re.sub(r"!\[([^\]]*)\]\(" + URL_MD + r"\)", imagem, t)

    def link(m):
        u = url_segura(m.group(2))
        if not u:
            return m.group(1)
        fora = re.match(r"^https?://", html.unescape(u)) and not html.unescape(u).startswith(SITE)
        extra = ' target="_blank" rel="noopener"' if fora else ""
        return '<a href="%s"%s>%s</a>' % (u, extra, m.group(1))
    t = re.sub(r"\[([^\]]+)\]\(" + URL_MD + r"\)", link, t)
    t = re.sub(r"\*\*(.+?)\*\*|__(.+?)__", lambda m: "<strong>%s</strong>" % (m.group(1) or m.group(2)), t)
    t = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])|(?<![\w_])_(?!\s)(.+?)(?<!\s)_(?![\w_])",
               lambda m: "<em>%s</em>" % (m.group(1) or m.group(2)), t)
    return re.sub(r"\x00(\d+)\x00", lambda m: guardados[int(m.group(1))], t)


def markdown(texto):
    linhas = texto.replace("\r\n", "\n").split("\n")
    out, i, n = [], 0, len(linhas)
    bloco = re.compile(r"^(#{1,6}\s|```|>|\||\s*([-*+]|\d+[.)])\s+|(\*\s*){3,}$|(-\s*){3,}$|(_\s*){3,}$)")
    while i < n:
        l = linhas[i]
        if not l.strip():
            i += 1
            continue
        # table: a "| a | b |" header, a "|---|---|" line, then rows (2026-11-30, comparison articles)
        if l.lstrip().startswith("|") and i + 1 < n and re.match(r"^\s*\|?\s*:?-{3,}", linhas[i + 1]):
            celulas = lambda t: [c.strip() for c in t.strip().strip("|").split("|")]
            cab = celulas(l)
            i += 2
            linhas_t = []
            while i < n and linhas[i].lstrip().startswith("|"):
                linhas_t.append(celulas(linhas[i]))
                i += 1
            th = "".join('<th scope="col">%s</th>' % inline(c) for c in cab)
            tr = "\n".join("<tr>%s</tr>" % "".join(
                ('<th scope="row">%s</th>' if j == 0 else "<td>%s</td>") % inline(c) for j, c in enumerate(r)) for r in linhas_t)
            out.append('<div class="art-table"><table>\n<thead><tr>%s</tr></thead>\n<tbody>\n%s\n</tbody>\n</table></div>' % (th, tr))
            continue
        if l.startswith("```"):
            i += 1
            cod = []
            while i < n and not linhas[i].startswith("```"):
                cod.append(linhas[i])
                i += 1
            i += 1
            out.append("<pre><code>%s</code></pre>" % html.escape("\n".join(cod), quote=False))
            continue
        m = re.match(r"^(#{1,6})\s+(.*?)\s*#*\s*$", l)
        if m:
            nivel = {1: 2, 2: 2, 3: 3}.get(len(m.group(1)), 4)
            out.append("<h%d>%s</h%d>" % (nivel, inline(m.group(2)), nivel))
            i += 1
            continue
        if re.match(r"^\s*((\*\s*){3,}|(-\s*){3,}|(_\s*){3,})$", l):
            out.append("<hr>")
            i += 1
            continue
        if l.startswith(">"):
            q = []
            while i < n and linhas[i].startswith(">"):
                q.append(re.sub(r"^>\s?", "", linhas[i]))
                i += 1
            out.append("<blockquote>%s</blockquote>" % markdown("\n".join(q)))
            continue
        m = re.match(r"^\s*([-*+]|\d+[.)])\s+", l)
        if m:
            ordenada = m.group(1)[0].isdigit()
            itens = []
            while i < n and linhas[i].strip():
                mi = re.match(r"^\s*([-*+]|\d+[.)])\s+(.*)$", linhas[i])
                if mi and (mi.group(1)[0].isdigit()) == ordenada:
                    itens.append(mi.group(2))
                elif itens:
                    itens[-1] += " " + linhas[i].strip()
                else:
                    break
                i += 1
            tag = "ol" if ordenada else "ul"
            out.append("<%s>\n%s\n</%s>" % (tag, "\n".join("<li>%s</li>" % inline(x) for x in itens), tag))
            continue
        par = []
        while i < n and linhas[i].strip() and not (par and bloco.match(linhas[i])):
            par.append(linhas[i].strip())
            i += 1
        out.append("<p>%s</p>" % inline(" ".join(par)))
    return "\n".join(out)


def minutos(md):
    palavras = len(re.findall(r"[\w'’-]+", re.sub(r"```.*?```", " ", md, flags=re.S)))
    return max(1, -(-palavras // 200))


def data_legivel(d):
    return "%d %s %d" % (d.day, MESES[d.month - 1], d.year)


# ---------- index and sitemap ----------
def entre(texto, ini, fim, novo, ficheiro):
    a, b = "<!-- %s -->" % ini, "<!-- %s -->" % fim
    if texto.count(a) != 1 or texto.count(b) != 1:
        falhar("%s: faltam as marcas %s / %s." % (ficheiro, a, b))
    antes, resto = texto.split(a)
    _, depois = resto.split(b)
    return antes + a + "\n" + novo + ("\n" if novo else "") + b + depois


def lista_html(artigos):
    if not artigos:
        return '<p class="post-empty">The first articles are on their way.</p>'
    itens = []
    for a in artigos:
        d = dt.date.fromisoformat(a["date"])
        itens.append(
            '<li class="post-item"><a class="post-link" href="/blog/%s/">'
            '<time class="mono post-date" datetime="%s">%s</time>'
            '<h2 class="post-h">%s</h2>'
            '<p class="post-sum">%s</p>'
            '<span class="mono post-more">Read article →</span></a></li>'
            % (a["slug"], a["date"], data_legivel(d), html.escape(a["title"]), html.escape(a["description"])))
    return '<ul class="post-list">\n%s\n</ul>' % "\n".join(itens)


def sitemap_xml(artigos):
    if not artigos:
        return ""
    ultima = max(a["modified"] for a in artigos)
    linhas = ["  <url><loc>%s/blog/</loc><lastmod>%s</lastmod></url>" % (SITE, ultima)]
    for a in artigos:
        linhas.append("  <url><loc>%s/blog/%s/</loc><lastmod>%s</lastmod></url>" % (SITE, a["slug"], a["modified"]))
    return "\n".join(linhas)


def main():
    if len(sys.argv) != 2 or sys.argv[1] in ("-h", "--help"):
        print(__doc__)
        sys.exit(0 if len(sys.argv) == 2 else 1)
    origem = os.path.abspath(sys.argv[1])
    if not os.path.isfile(origem):
        falhar("não encontro " + sys.argv[1])
    meta, corpo = separar(ler(origem))
    titulo, desc = meta.get("title", "").strip(), meta.get("description", "").strip()
    if not titulo or not desc:
        falhar("o cabeçalho precisa de 'title' e 'description'.")
    if len(desc) > 170:
        print("Aviso: a description tem %d caracteres; o Google mostra cerca de 155." % len(desc))
    if os.path.basename(origem).startswith("_"):
        falhar("os ficheiros que começam por '_' (como _exemplo.md) são modelos e não se publicam.")
    slug = slugificar(meta.get("slug") or os.path.splitext(os.path.basename(origem))[0])
    if not slug or slug.startswith("_") or slug == "rascunhos":
        falhar("slug inválido: " + repr(slug))
    hoje = dt.date.today().isoformat()

    reg_path = os.path.join(RAIZ, "blog", "artigos.json")
    artigos = json.loads(ler(reg_path)) if os.path.exists(reg_path) else []
    antigo = next((a for a in artigos if a["slug"] == slug), None)
    data = meta.get("date") or (antigo["date"] if antigo else hoje)
    try:
        d = dt.date.fromisoformat(data)
    except ValueError:
        falhar("date tem de ser AAAA-MM-DD, não " + repr(data))
    if not corpo.strip():
        falhar("o artigo não tem texto.")

    url = "%s/blog/%s/" % (SITE, slug)
    ld = {
        "@context": "https://schema.org", "@type": "Article", "headline": titulo, "description": desc,
        "datePublished": d.isoformat(), "dateModified": hoje if antigo else max(hoje, d.isoformat()),
        "image": SITE + "/assets/og-image.png?v=3", "url": url,
        "mainEntityOfPage": {"@type": "WebPage", "@id": url},
        "author": {"@type": "Organization", "name": "ProvenDrop", "url": SITE + "/"},
        "publisher": {"@type": "Organization", "name": "ProvenDrop", "url": SITE + "/",
                      "logo": {"@type": "ImageObject", "url": SITE + "/apple-touch-icon.png"}},
    }
    modificado = ld["dateModified"]
    campos = {
        "TITLE": html.escape(titulo), "DESCRIPTION": html.escape(desc), "URL": url, "SLUG": slug,
        "DATE_ISO": d.isoformat(), "MODIFIED_ISO": modificado, "DATE_LABEL": data_legivel(d),
        "MINUTES": str(minutos(corpo)), "BODY": markdown(corpo),
        "JSON_LD": json.dumps(ld, ensure_ascii=False).replace("<", "\\u003c"),
        # "sample: yes" in the header: the free sample form (blog/_amostra.html) at the end of the article
        "AMOSTRA": ler(os.path.join(RAIZ, "blog", "_amostra.html")).replace("{{SLUG}}", slug)
                   if meta.get("sample", "").strip().lower() in ("yes", "sim", "true", "1") else "",
    }
    modelo = ler(os.path.join(RAIZ, "blog", "_modelo.html"))
    modelo = re.sub(r"<!-- Article template\..*?-->\n", "", modelo, flags=re.S)
    modelo = re.sub(r"<!--SO-MODELO-->.*?<!--/SO-MODELO-->\n", "", modelo, flags=re.S)
    pagina = re.sub(r"\{\{([A-Z_]+)\}\}", lambda m: campos[m.group(1)], modelo)
    gravar(os.path.join(RAIZ, "blog", slug, "index.html"), pagina)

    registo = {"slug": slug, "title": titulo, "description": desc, "date": d.isoformat(), "modified": modificado}
    artigos = [a for a in artigos if a["slug"] != slug] + [registo]
    artigos.sort(key=lambda a: (a["date"], a["title"]), reverse=True)
    gravar(reg_path, json.dumps(artigos, ensure_ascii=False, indent=2) + "\n")

    idx_path = os.path.join(RAIZ, "blog", "index.html")
    gravar(idx_path, entre(ler(idx_path), "ARTIGOS:INICIO", "ARTIGOS:FIM", lista_html(artigos), "blog/index.html"))
    sm_path = os.path.join(RAIZ, "sitemap.xml")
    gravar(sm_path, entre(ler(sm_path), "BLOG:INICIO", "BLOG:FIM", sitemap_xml(artigos), "sitemap.xml"))

    print("%s artigo: blog/%s/index.html (%s min, %s)" % ("Atualizado" if antigo else "Novo", slug, campos["MINUTES"],
                                                         data_legivel(d)))
    print("Índice e sitemap atualizados. Vê em http://127.0.0.1:8765/blog/%s/ e depois faz commit e push." % slug)


if __name__ == "__main__":
    main()
