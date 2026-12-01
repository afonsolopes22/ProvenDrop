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
