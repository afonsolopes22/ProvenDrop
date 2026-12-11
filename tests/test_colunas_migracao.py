"""As colunas que a rotina envia com `publicar_plataforma.py --produtos` têm de existir na migração 0043.

A rotina (fora deste repositório) faz upsert em `produtos`, `produto_lojas` e `produto_historico` e envia a coluna
nova `orcamento` em `feed_dia`. Uma chave enviada que não exista na base de dados dá "coluna inexistente" em
produção; o ensaio a seco da rotina só imprime contagens e não apanha isso. Este teste lê o SQL da migração e
compara. Sem rede e sem base de dados.

Correr:  python3 -m pytest -q tests/test_colunas_migracao.py
"""
import re
from pathlib import Path

MIGRACAO = Path(__file__).resolve().parents[1] / "supabase" / "migrations" / "0043_produtos.sql"

# As chaves que a rotina envia, tal e qual (pedido de 2026-12-10). Chaves sem valor não vão.
ENVIADAS = {
    "produtos": [
        "id_grupo", "titulo", "nicho", "mercado_destaque", "orcamento", "estado", "anuncios", "dias_ativo",
        "data_inicio", "alcance_eu", "alcance_n", "referencia", "preco_min", "preco_max", "moeda", "imagem_url",
        "atualizado_em",
    ],
    "produto_lojas": ["id_grupo", "link_produto", "loja", "anuncios", "data_inicio", "alcance_eu", "meta_page_id"],
    "produto_historico": ["id_grupo", "dia", "anuncios_ativos", "alcance_eu"],
}
# Chaves do upsert (on_conflict): têm de ser a chave primária.
CHAVES = {
    "produtos": ["id_grupo"],
    "produto_lojas": ["id_grupo", "link_produto"],
    "produto_historico": ["id_grupo", "dia"],
}
# Tudo o resto pode faltar no envio: não pode ser NOT NULL sem valor por omissão.
OBRIGATORIAS = {"produtos": {"id_grupo", "estado", "atualizado_em"}, "produto_lojas": {"id_grupo", "link_produto"},
                "produto_historico": {"id_grupo", "dia"}}
NAO_E_COLUNA = {"primary", "constraint", "check", "foreign", "unique", "exclude", "like"}


def _sql() -> str:
    texto = MIGRACAO.read_text(encoding="utf-8")
    return "\n".join(linha.split("--", 1)[0] for linha in texto.splitlines())


def _corpo(sql: str, tabela: str) -> str:
    m = re.search(r"create\s+table\s+(?:if\s+not\s+exists\s+)?public\." + re.escape(tabela) + r"\s*\(", sql, re.I)
    assert m, f"a migração não cria public.{tabela}"
    nivel, i = 1, m.end()
    while nivel and i < len(sql):
        nivel += {"(": 1, ")": -1}.get(sql[i], 0)
        i += 1
    assert nivel == 0, f"parênteses por fechar em public.{tabela}"
    return sql[m.end():i - 1]


def _itens(corpo: str) -> list[str]:
    """Parte a definição da tabela nas vírgulas de fora (as de dentro de parênteses e de aspas não contam)."""
    itens, atual, nivel, aspas = [], "", 0, False
    for c in corpo:
        if c == "'":
            aspas = not aspas
        elif not aspas and c in "()":
            nivel += 1 if c == "(" else -1
        if c == "," and nivel == 0 and not aspas:
            itens.append(atual.strip())
            atual = ""
        else:
            atual += c
    if atual.strip():
        itens.append(atual.strip())
    return itens


def colunas(tabela: str) -> dict[str, str]:
    """nome da coluna → a sua definição (em minúsculas)."""
    res = {}
    for item in _itens(_corpo(_sql(), tabela)):
        nome = item.split()[0].strip('"').lower()
        if nome not in NAO_E_COLUNA:
            res[nome] = item.lower()
    return res


def chave_primaria(tabela: str) -> list[str]:
    corpo = _corpo(_sql(), tabela)
    m = re.search(r"primary\s+key\s*\(([^)]*)\)", corpo, re.I)
    if m:
        return [c.strip().strip('"').lower() for c in m.group(1).split(",")]
    return [nome for nome, definicao in colunas(tabela).items() if "primary key" in definicao]


def test_a_migracao_existe():
    assert MIGRACAO.is_file(), f"falta {MIGRACAO.name}"


def test_todas_as_chaves_enviadas_existem_na_migracao():
    em_falta = {t: [c for c in chaves if c not in colunas(t)] for t, chaves in ENVIADAS.items()}
    em_falta = {t: f for t, f in em_falta.items() if f}
    assert not em_falta, f"colunas enviadas pela rotina que a migração não cria: {em_falta}"


def test_as_chaves_do_upsert_sao_a_chave_primaria():
    for tabela, chaves in CHAVES.items():
        assert chave_primaria(tabela) == chaves, f"{tabela}: chave primária {chave_primaria(tabela)}, esperada {chaves}"


def test_o_que_pode_faltar_no_envio_nao_e_obrigatorio():
    for tabela, chaves in ENVIADAS.items():
        cols = colunas(tabela)
        for c in chaves:
            obrigatoria = "not null" in cols[c] or "primary key" in cols[c] or c in chave_primaria(tabela)
            if c in OBRIGATORIAS[tabela]:
                assert obrigatoria, f"{tabela}.{c} devia ser obrigatória"
            else:
                assert not obrigatoria, f"{tabela}.{c} não pode ser NOT NULL: a rotina não a envia quando não há valor"


def test_nenhum_numero_tem_valor_por_omissao():
    """Sem medição = vazio, nunca 0: nenhuma coluna numérica pode ter DEFAULT."""
    for tabela in ENVIADAS:
        for nome, definicao in colunas(tabela).items():
            if re.search(r"\b(integer|numeric|smallint|bigint|real|double)\b", definicao):
                assert "default" not in definicao, f"{tabela}.{nome} tem DEFAULT: {definicao}"


def test_id_grupo_aceita_barras_e_pontos():
    """id_grupo é "loja.com/products/handle": só text, sem expressão regular que o possa recusar."""
    for tabela in ENVIADAS:
        definicao = colunas(tabela)["id_grupo"]
        assert re.match(r"id_grupo\s+text\b", definicao), f"{tabela}.id_grupo não é text: {definicao}"
        assert "~" not in definicao and "check" not in definicao, f"{tabela}.id_grupo tem uma restrição: {definicao}"


def test_lojas_e_historico_caem_com_o_produto():
    for tabela in ("produto_lojas", "produto_historico"):
        definicao = colunas(tabela)["id_grupo"]
        assert re.search(r"references\s+public\.produtos\s*\(\s*id_grupo\s*\)\s+on\s+delete\s+cascade", definicao), \
            f"{tabela}.id_grupo sem ON DELETE CASCADE para produtos: {definicao}"


def test_feed_dia_recebe_a_coluna_orcamento():
    sql = _sql()
    m = re.search(r"alter\s+table\s+public\.feed_dia\s+add\s+column\s+if\s+not\s+exists\s+orcamento\s+text\b([^;]*);", sql, re.I)
    assert m, "a migração não acrescenta feed_dia.orcamento (text)"
    assert re.search(r"check\s*\(\s*orcamento\s+in\s*\(\s*'low'\s*,\s*'mid'\s*,\s*'high'\s*\)\s*\)", m.group(1), re.I), \
        "feed_dia.orcamento sem check (orcamento in ('low','mid','high'))"
    # 0039: cada coluna nova de feed_dia precisa do seu GRANT, senão a área de membros dá erro ao pedi-la.
    assert re.search(r"grant\s+select\s*\(\s*orcamento\s*\)\s+on\s+(table\s+)?public\.feed_dia\s+to\s+authenticated", sql, re.I), \
        "falta: grant select (orcamento) on public.feed_dia to authenticated"
