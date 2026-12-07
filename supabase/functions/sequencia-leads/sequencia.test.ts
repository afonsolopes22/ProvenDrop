// deno test --allow-env supabase/functions/sequencia-leads/
import { assert, assertEquals } from "jsr:@std/assert@1";
import { enviadosHoje, type Lead, proximo } from "./escolha.ts";
import { destino, moldeSequencia } from "./textos.ts";

const H = 3_600_000, D = 24 * H;
const agora = new Date("2026-12-10T11:05:00Z");            // 11:05 in Lisbon (winter)
const atras = (ms: number) => new Date(agora.getTime() - ms).toISOString();
const lead = (o: Partial<Lead>): Lead => ({ email: "a@example.com", amostra_enviada_em: atras(2 * D), unsubscribed_em: null, seq_dia2_em: null, seq_dia4_em: null, seq_dia7_em: null, ...o });
const nada = new Set<string>();

Deno.test("who gets what: timing, order, one per day, exits", () => {
  assertEquals(proximo(lead({ amostra_enviada_em: atras(2 * D - H) }), agora, nada), null, "not 2 days yet");
  assertEquals(proximo(lead({}), agora, nada), 2);
  assertEquals(proximo(lead({ amostra_enviada_em: null }), agora, nada), null, "no sample, nothing");
  assertEquals(proximo(lead({ unsubscribed_em: atras(H) }), agora, nada), null, "unsubscribed");
  assertEquals(proximo(lead({}), agora, new Set(["a@example.com"])), null, "already a member");
  assertEquals(proximo(lead({ amostra_enviada_em: atras(4 * D), seq_dia2_em: atras(2 * D) }), agora, nada), 4);
  assertEquals(proximo(lead({ amostra_enviada_em: atras(3 * D), seq_dia2_em: atras(D) }), agora, nada), null, "day 4 not due");
  assertEquals(proximo(lead({ amostra_enviada_em: atras(7 * D), seq_dia2_em: atras(5 * D), seq_dia4_em: atras(3 * D) }), agora, nada), 7);
  assertEquals(proximo(lead({ amostra_enviada_em: atras(9 * D), seq_dia2_em: atras(7 * D), seq_dia4_em: atras(5 * D), seq_dia7_em: atras(2 * D) }), agora, nada), null, "all sent");
  // fell behind: 10 days, nothing sent → day 2 today; day 2 sent today → nothing more today
  assertEquals(proximo(lead({ amostra_enviada_em: atras(10 * D) }), agora, nada), 2);
  assertEquals(proximo(lead({ amostra_enviada_em: atras(10 * D), seq_dia2_em: atras(H) }), agora, nada), null, "never two on the same day");
  assertEquals(proximo(lead({ amostra_enviada_em: atras(10 * D), seq_dia2_em: atras(D) }), agora, nada), 4);
});

Deno.test("daily cap counts today's sends (Lisbon day)", () => {
  const ls = [lead({ seq_dia2_em: atras(H) }), lead({ seq_dia2_em: atras(2 * D), seq_dia4_em: atras(2 * H) }), lead({ seq_dia2_em: atras(D) })];
  assertEquals(enviadosHoje(ls, agora), 2);
});

const SITE = "https://provendrop.com", UUID_FALSO = "00000000-0000-4000-8000-000000000000";
for (const lingua of ["en", "pt"] as const) for (const dia of [2, 4, 7] as const) {
  Deno.test(`e-mail day ${dia} (${lingua}): approved copy, buttons, unsubscribe`, () => {
    const cancelar = `${SITE}/unsubscribe.html?${lingua === "pt" ? "l=pt&" : ""}t=${UUID_FALSO}`;
    const m = moldeSequencia(dia, lingua, SITE, cancelar);
    assert(m.html.startsWith(`<!doctype html><html lang="${lingua === "pt" ? "pt-PT" : "en"}">`));
    const links = [...m.html.matchAll(/href="([^"]+)"/g)].map((x) => x[1].replaceAll("&amp;", "&"));
    assertEquals(links, [destino(SITE, dia, lingua), cancelar]);
    assert(links[0].startsWith(lingua === "pt" ? `${SITE}/pt/?` : `${SITE}/?`) && links[0].includes(`utm_campaign=leads_dia${dia}`));
    assert(m.text.includes(cancelar) && m.text.includes(links[0]));
    for (const parte of [m.html, m.text]) {
      assert(!/<script|testimonial|customers say|clientes dizem/i.test(parte));
      if (lingua === "pt") assert(!/\b(você|lhe|Receba|Veja|Pode)\b/.test(parte), "tu, not você");
    }
  });
}

Deno.test("approved facts in the copy", () => {
  const t = (d: 2 | 4 | 7, l: "en" | "pt") => moldeSequencia(d, l, SITE, "x").text;
  assert(t(2, "en").includes("1–2 days") && t(2, "pt").includes("1–2 dias"));
  assert(!/in a day|num dia/.test(t(2, "en") + t(2, "pt")));
  assert(t(2, "en").includes("2 - Video prompt.txt") && t(2, "pt").includes("2 - Video prompt.txt"));
  assert(t(4, "en").includes("About 4h 15m") && t(4, "en").includes("about 2 minutes") && t(4, "pt").includes("Cerca de 4h 15m"));
  assert(t(7, "en").includes("€40 the first month (it includes the €25 joining fee), then €15 a month"));
  assert(t(7, "pt").includes("40 € no primeiro mês (inclui a taxa de adesão de 25 €), depois 15 € por mês"));
  assert(t(7, "en").includes("no minimum term") && t(7, "en").includes("Manage subscription") && t(7, "en").includes("until the end of the month you've paid for"));
  assert(t(7, "pt").includes("Não há período mínimo") && t(7, "pt").includes("até ao fim do mês que já pagaste"));
  assert(moldeSequencia(2, "en", SITE, "x").subject === "From collection to live ad in 1–2 days");
});
