// Cartão novo durante um atraso → a fatura em aberto é cobrada logo (cobrar_ja.ts). Base e Stripe em memória.
import { assertEquals } from "jsr:@std/assert@1";
import { cobrarAposCartaoNovo, type DepsCobrar, type LinhaCobrar } from "./cobrar_ja.ts";

const DIA = 864e5;
const T0 = Date.parse("2026-12-04T10:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

function mundo(inicial: Partial<LinhaCobrar> = {}, o: { is_test?: boolean; abertas?: string[]; porOmissao?: string | null; recusa?: boolean; falhaFixar?: boolean } = {}) {
  const linha: LinhaCobrar = { stripe_subscription_id: "sub_1", email: "membro@example.com", estado: "em_atraso", prazo_pagamento: iso(T0 + 3 * DIA), corte_em: null, ...inicial };
  const m = {
    linha, agora: T0 + DIA, abertas: o.abertas ?? ["in_1"], pagamentos: [] as Array<{ fatura: string; pm: string }>, tentativas: 0,
    metodoDaSub: null as string | null, sincronizacoes: 0,
  };
  const deps: DepsCobrar = {
    agora: () => m.agora,
    membro: () => Promise.resolve({ is_test: !!o.is_test }),
    faturasAbertas: () => Promise.resolve([...m.abertas]),
    metodoPorOmissao: () => Promise.resolve(o.porOmissao ?? null),
    pagar: (fatura, pm) => {
      m.tentativas++;
      if (o.recusa) return Promise.reject(new Error("card_declined"));
      m.pagamentos.push({ fatura, pm }); m.abertas = m.abertas.filter((f) => f !== fatura);
      return Promise.resolve();
    },
    fixarMetodo: (_id, pm) => { if (o.falhaFixar) return Promise.reject(new Error("Stripe 500")); m.metodoDaSub = pm; return Promise.resolve(); },
    sincronizar: () => { m.sincronizacoes++; m.linha.estado = "ativo"; return Promise.resolve(); },
  };
  return { m, deps };
}

Deno.test("cartão novo dentro do prazo → fatura em aberto paga com esse cartão, subscrição sincronizada (acesso volta logo)", async () => {
  const { m, deps } = mundo();
  const r = await cobrarAposCartaoNovo(deps, [m.linha], "pm_novo");
  assertEquals(m.pagamentos, [{ fatura: "in_1", pm: "pm_novo" }]);
  assertEquals(m.metodoDaSub, "pm_novo"); // as renovações seguintes usam o cartão novo
  assertEquals(m.sincronizacoes, 1);
  assertEquals(r, { vistas: 1, pagas: 1, recusadas: 0, erros: 0 });
});

Deno.test("dois eventos do mesmo cartão → uma só cobrança", async () => {
  const { m, deps } = mundo();
  await cobrarAposCartaoNovo(deps, [m.linha], "pm_novo");
  const r2 = await cobrarAposCartaoNovo(deps, [m.linha], "pm_novo"); // a linha já está 'ativo'
  assertEquals(m.pagamentos.length, 1);
  assertEquals(r2.pagas, 0);
});

Deno.test("cartão recusado → não lança, não sincroniza, fica em atraso com o mesmo prazo", async () => {
  const { m, deps } = mundo({}, { recusa: true });
  const r = await cobrarAposCartaoNovo(deps, [m.linha], "pm_mau");
  assertEquals(r, { vistas: 1, pagas: 0, recusadas: 1, erros: 0 });
  assertEquals(m.sincronizacoes, 0);
  assertEquals(m.metodoDaSub, null);
  assertEquals(m.linha.estado, "em_atraso");
  assertEquals(m.linha.prazo_pagamento, iso(T0 + 3 * DIA));
});

Deno.test("prazo já passado → não cobra (o corte trata)", async () => {
  const { m, deps } = mundo();
  m.agora = T0 + 3 * DIA + 1;
  const r = await cobrarAposCartaoNovo(deps, [m.linha], "pm_novo");
  assertEquals(m.tentativas, 0);
  assertEquals(r.vistas, 0);
});

Deno.test("só cobra quem está em_atraso e ainda não foi cortado", async () => {
  for (const inicial of [{ estado: "ativo" }, { estado: "cancelado" }, { estado: "teste" }, { corte_em: iso(T0) }]) {
    const { m, deps } = mundo(inicial);
    await cobrarAposCartaoNovo(deps, [m.linha], "pm_novo");
    assertEquals(m.tentativas, 0, JSON.stringify(inicial));
  }
});

Deno.test("conta de teste → nunca toca no Stripe", async () => {
  const { m, deps } = mundo({}, { is_test: true });
  await cobrarAposCartaoNovo(deps, [m.linha], "pm_novo");
  assertEquals(m.tentativas, 0);
});

Deno.test("sem fatura em aberto → nada a cobrar, nada sincronizado", async () => {
  const { m, deps } = mundo({}, { abertas: [] });
  const r = await cobrarAposCartaoNovo(deps, [m.linha], "pm_novo");
  assertEquals(m.tentativas, 0);
  assertEquals(m.sincronizacoes, 0);
  assertEquals(r.pagas, 0);
});

Deno.test("evento sem cartão → usa o cartão por omissão; se não houver nenhum, não cobra", async () => {
  const a = mundo({}, { porOmissao: "pm_omissao" });
  await cobrarAposCartaoNovo(a.deps, [a.m.linha], null);
  assertEquals(a.m.pagamentos, [{ fatura: "in_1", pm: "pm_omissao" }]);
  const b = mundo();
  await cobrarAposCartaoNovo(b.deps, [b.m.linha], null);
  assertEquals(b.m.tentativas, 0);
});

Deno.test("pagou mas o Stripe falhou ao fixar o cartão na subscrição → sincroniza na mesma", async () => {
  const { m, deps } = mundo({}, { falhaFixar: true });
  const r = await cobrarAposCartaoNovo(deps, [m.linha], "pm_novo");
  assertEquals(r.pagas, 1);
  assertEquals(m.sincronizacoes, 1);
});
