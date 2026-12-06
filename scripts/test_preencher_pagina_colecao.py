"""Testes de scripts/preencher_pagina_colecao.py (python -m unittest scripts/test_preencher_pagina_colecao.py)."""
import io
import os
import sys
import unittest
import zipfile

sys.path.insert(0, os.path.dirname(__file__))
import preencher_pagina_colecao as p  # noqa: E402


class Testes(unittest.TestCase):
    def test_id_curto_estavel(self):
        a = p.id_curto("https://www.example.com/collections/coats/")
        self.assertRegex(a, r"^[A-HJ-NP-Z2-9]{6}$")
        self.assertEqual(a, p.id_curto("http://example.com/collections/coats?x=1#y"))
        self.assertIsNone(p.id_curto(""))

    def test_frontmatter_e_campos(self):
        nota = ('---\ndata: 2026-11-11\nlink_colecao: https://example.com/collections/coats\nscore_gb: 7.45\nscore_ca: 5.80\n'
                'score_us: \npreco_min: 39.95\npreco_max: "49.95"\nmoeda: gbp\nmeta_page_id: "1223343530865327"\n'
                'confirmada_em: 2026-11-24\n---\n# corpo\n')
        c = p.campos_da_nota(p.frontmatter(nota))
        self.assertEqual(c["scores_mercado"], {"GB": 7.45, "CA": 5.8})
        self.assertEqual((c["preco_min"], c["preco_max"], c["moeda"]), (39.95, 49.95, "GBP"))
        self.assertEqual(c["meta_page_id"], "1223343530865327")
        self.assertEqual((c["data_analise"], c["data_confirmacao"]), ("2026-11-11", "2026-11-24"))

    def test_campos_invalidos_ficam_de_fora(self):
        c = p.campos_da_nota({"score_gb": "12", "preco_min": "50", "preco_max": "40", "moeda": "EUR", "meta_page_id": "abc", "data": "ontem"})
        self.assertEqual(c, {})

    def test_procura_por_mercado(self):
        corpo = "\n".join([
            "| País | Score | Trends | Anúncios da coleção lá | 🟢? |",
            "|---|---|---|---|---|",
            "| ES | 7.13 | ✅ (chaqueta, 100, 30d +37,3 %) | sim (26 anúncios) | 🟢 (destaque) |",
            "| DK | 4,33 | ⚠️ (herrejakke, 10,5) | não | — |",
            "| GB | 5.89 | ⚠ sem variação | não | — |",
            "| FR | 3.10 | ❌ (nível 2) | não | — |",
            "| IT | 6.07 | sem dados | não | — |",      # sem estado legível: fica de fora, nunca "sem"
            "| NL | 6.00 | ✅ | não | — |",              # fora dos 8 mercados da página
            "",
            "## Validação Google Trends por país",
            "| US | mens jacket | 100 | +22,7 % | ✅ |",  # outra tabela (2.ª coluna não é a nota): ignorada
            "| ES | 1.00 | ❌ | não | — |",              # repetido: vale a primeira linha
        ])
        self.assertEqual(p.procura_da_nota(corpo), {"ES": "ok", "DK": "fraco", "GB": "fraco", "FR": "sem"})
        self.assertEqual(p.procura_da_nota("sem tabela"), {})

    def test_ler_notas_junta_a_procura_do_corpo(self):
        import tempfile
        cab = "---\ndata: {}\nlink_colecao: https://example.com/collections/{}\nscore_es: 7.13\n---\n"
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, "a.md"), "w", encoding="utf-8") as f:   # tabela para lá dos primeiros 20 000 caracteres
                f.write(cab.format("2026-11-24", "coats") + "x" * 25000 + "\n| ES | 7.13 | ✅ | sim | 🟢 |\n| DE | 6.00 | ❌ | não | — |\n")
            with open(os.path.join(d, "b.md"), "w", encoding="utf-8") as f:
                f.write(cab.format("2026-11-20", "hats") + "sem tabela\n")
            notas = p.ler_notas(d)
        a, b = (p.campos_da_nota(notas[p.id_curto("https://example.com/collections/" + x)]) for x in ("coats", "hats"))
        self.assertEqual(a["procura_mercado"], {"ES": "ok", "DE": "sem"})
        self.assertEqual(a["scores_mercado"], {"ES": 7.13})
        self.assertNotIn("procura_mercado", b)

    def test_sem_a_coluna_procura_mercado_os_outros_campos_seguem(self):
        class Falso:
            def __init__(self, coluna_existe):
                self.coluna_existe, self.escritos = coluna_existe, []

            def patch(self, filtro, campos, contexto):
                if "procura_mercado" in campos and not self.coluna_existe:
                    raise RuntimeError("nota X: HTTP 400 Could not find the 'procura_mercado' column of 'feed_dia' in the schema cache")
                if "preco_min" in campos and campos["preco_min"] < 0:
                    raise RuntimeError("nota X: HTTP 400 outra coisa")
                self.escritos.append(dict(campos))

        campos = {"scores_mercado": {"ES": 7.13}, "procura_mercado": {"ES": "ok"}}
        com, sem = Falso(True), Falso(False)
        self.assertEqual(p.gravar_nota(com, "ABCDEF", dict(campos)), campos)
        self.assertEqual(p.gravar_nota(sem, "ABCDEF", dict(campos)), {"scores_mercado": {"ES": 7.13}})
        self.assertEqual(sem.escritos, [{"scores_mercado": {"ES": 7.13}}])
        self.assertEqual(p.gravar_nota(sem, "ABCDEF", {"procura_mercado": {"ES": "ok"}}), {})
        with self.assertRaises(RuntimeError):   # outro erro não é engolido
            p.gravar_nota(com, "ABCDEF", {"preco_min": -1})

    def test_conteudo_do_kit(self):
        from PIL import Image
        b = io.BytesIO()
        with zipfile.ZipFile(b, "w") as z:
            for n in (10, 2, 1):
                im = io.BytesIO(); Image.new("RGB", (2400, 1600), (200, 180, 150)).save(im, "JPEG")
                z.writestr(f"1 - Creatives/product_{n}.jpg", im.getvalue())
            z.writestr("1 - Creatives/Creative prompt.txt", "Studio photo\n")
            z.writestr("2 - Video prompt.txt", "8-second video")
        fotos, cri, vid = p.conteudo_do_kit(b.getvalue(), 1200)
        self.assertEqual(len(fotos), 3)
        self.assertEqual(Image.open(io.BytesIO(fotos[0])).size, (1200, 800))
        self.assertEqual((cri, vid), ("Studio photo", "8-second video"))

    def test_paginas_meta_do_base(self):
        import json, tempfile
        with tempfile.TemporaryDirectory() as d:
            f = os.path.join(d, "base.json")
            json.dump({"colecoes": {"https://a.com/collections/x": {"meta_page_id": "111112"}},
                       "lojas_genericas": [{"loja": "www.b.com", "meta_page_id": "222223"}], "meta_pages": {"c.com": "333334"}}, open(f, "w"))
            por_id, por_loja = p.paginas_meta(f)
        self.assertEqual(por_id[p.id_curto("https://a.com/collections/x")], "111112")
        self.assertEqual((por_loja["b.com"], por_loja["c.com"]), ("222223", "333334"))
        self.assertEqual(p.dominio("https://www.B.com/collections/y?z"), "b.com")

    def test_token_reutilizado(self):
        u = "https://x.supabase.co/storage/v1/object/public/fotos/kit/ABCDEF-" + "a" * 32 + "-1.jpg"
        self.assertEqual(p.token_de([u]), "a" * 32)
        self.assertIsNone(p.token_de([]))


if __name__ == "__main__":
    unittest.main()
