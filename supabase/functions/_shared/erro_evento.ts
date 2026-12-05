// Causa de um evento do Stripe que falhou, para stripe_eventos.erro (2026-12-05, pedido do Afonso).
//
// Quando o webhook não consegue processar um evento, guarda aqui o porquê, e o alerta diário da reconciliação
// mostra-o ao lado do id: sabe-se a causa sem ir aos registos da função. O texto nunca leva segredos (chaves,
// tokens) nem dados pessoais (e-mails, valores de chaves da base, números longos como telefones ou cartões) e tem
// no máximo 300 caracteres. Mascara-se PRIMEIRO e corta-se no fim: cortar antes podia partir um e-mail a meio e
// deixá-lo passar. Sem rede nem Deno.env (erro_evento.test.ts).

export const MAX_ERRO = 300;

function mascarar(s: string): string {
  return s
    .replace(/\b(re|sk_test|sk_live|rk_test|rk_live|pk_test|pk_live|whsec)_[A-Za-z0-9_-]+/g, "$1_…")
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_.-]+/g, "eyJ…")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "<e-mail>")
    // Postgres: "Key (email)=(valor) already exists." → o valor pode ser de um cliente.
    .replace(/(Key \([^)]*\))=\([^)]*\)/g, "$1=(…)")
    // Postgres: "Failing row contains (…a linha inteira…)" → nomes, lojas, tudo. Corta-se daí até ao fim.
    .replace(/Failing row contains \([\s\S]*$/, "Failing row contains (…)")
    // Números soltos com 9 ou mais algarismos (telefone, cartão). Ids (sub_1UX…) e datas ISO não são soltos.
    .replace(/(?<![A-Za-z0-9_])\+?\d[\d ().-]{7,}\d(?![A-Za-z0-9_])/g, "<número>");
}

/** Texto curto e limpo da causa: "[tipo/código] mensagem". Nunca vazio. */
export function mensagemDeErro(e: unknown): string {
  const o = (e && typeof e === "object" ? e : {}) as { name?: unknown; type?: unknown; code?: unknown; message?: unknown; details?: unknown };
  const txt = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
  const prefixo = [txt(o.type), txt(o.code)].filter(Boolean).join("/");
  // Do detalhe da base só fica a forma "Key (coluna)=(…)", que diz qual a restrição; o resto pode ser uma linha inteira.
  const chave = /Key \([^)]*\)=\([^)]*\)[^.]*\.?/.exec(txt(o.details))?.[0] ?? "";
  const corpo = typeof e === "string" ? e : [txt(o.message), chave].filter(Boolean).join(" ");
  const nome = e instanceof Error && e.name && e.name !== "Error" ? e.name : "";
  const bruto = [prefixo ? `[${prefixo}]` : "", corpo || nome].filter(Boolean).join(" ");
  const limpo = mascarar(bruto).replace(/\s+/g, " ").trim();
  return (limpo || "erro sem mensagem").slice(0, MAX_ERRO);
}
