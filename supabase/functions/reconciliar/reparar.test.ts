// deno test supabase/functions/reconciliar/reparar.test.ts
import { assertEquals } from "jsr:@std/assert@1";
import { emFalta, ESPERA_MS, linhaReparacao, MAX_REPARACOES, reparar } from "./reparar.ts";

const AGORA = Date.parse("2026-12-06T10:40:00Z");
const ha = (min: number) => AGORA - min * 60e3;

Deno.test("em falta: só as vivas, fora da base e com mais de 15 minutos", () => {
  const stripe = [
    { id: "sub_na_base", estado: "ativo", criadaMs: ha(600) },
    { id: "sub_falta", estado: "ativo", criadaMs: ha(60) },
    { id: "sub_recente", estado: "ativo", criadaMs: ha(5) },          // o webhook ainda pode estar a tratar dela
    { id: "sub_cancelada", estado: "cancelado", criadaMs: ha(600) },  // fica só no relatório
    { id: "sub_atraso", estado: "em_atraso", criadaMs: ha(120) },
    { id: "sub_incompleta", estado: "incompleto", criadaMs: ha(30) },
  ];
  assertEquals(emFalta(stripe, new Set(["sub_na_base"]), AGORA), ["sub_atraso", "sub_falta", "sub_incompleta"]);
  assertEquals(emFalta(stripe, new Set(stripe.map((s) => s.id)), AGORA), []);
  assertEquals(emFalta([{ id: "sub_x", estado: "ativo", criadaMs: AGORA - ESPERA_MS }], new Set(), AGORA), []); // exatamente 15 min: ainda espera
});

Deno.test("em falta: no máximo 5 por corrida, as mais antigas primeiro", () => {
  const muitas = Array.from({ length: 12 }, (_, i) => ({ id: `sub_${i}`, estado: "ativo", criadaMs: ha(100 + i) }));
  const ids = emFalta(muitas, new Set(), AGORA);
  assertEquals(ids.length, MAX_REPARACOES);
  assertEquals(ids[0], "sub_11");
});

Deno.test("reparar: regista o que o webhook respondeu e nunca lança", async () => {
  const pedidos: string[] = [];
  const r = await reparar(["sub_ok", "sub_500", "sub_rede", "sub_ignorada"], (id) => {
    pedidos.push(id);
    if (id === "sub_ok") return Promise.resolve({ status: 200, corpo: { ok: true, estado: "ativo", origem: "direto", acesso: true } });
    if (id === "sub_500") return Promise.resolve({ status: 500, corpo: { erro: "erro interno" } });
    if (id === "sub_ignorada") return Promise.resolve({ status: 200, corpo: { ignorado: "sem e-mail" } });
    return Promise.reject(new Error("rede"));
  });
  assertEquals(pedidos, ["sub_ok", "sub_500", "sub_rede", "sub_ignorada"]); // uma falha não trava as seguintes
  assertEquals(r.map((x) => x.ok), [true, false, false, false]);
  assertEquals(linhaReparacao(r[0]), "• sub_ok: registada (estado ativo, origem direto, acesso sim)");
  assertEquals(linhaReparacao(r[1]), "• sub_500: reparação falhou (HTTP 500)");
  assertEquals(linhaReparacao(r[2]), "• sub_rede: reparação falhou (sem resposta do webhook)");
});
