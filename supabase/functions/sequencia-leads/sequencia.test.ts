// deno test --allow-env supabase/functions/sequencia-leads/
import { assert, assertEquals } from "jsr:@std/assert@1";
import { enviadosHoje, type Lead, proximo } from "./escolha.ts";
import { destino, moldeSequencia } from "./textos.ts";

const H = 3_600_000, D = 24 * H;
const agora = new Date("2026-12-10T11:05:00Z");            // 11:05 in Lisbon (winter)
const atras = (ms: number) => new Date(agora.getTime() - ms).toISOString();
const lead = (o: Partial<Lead>): Lead => ({ email: "a@example.com", amostra_enviada_em: atras(2 * D), unsubscribed_em: null, seq_dia2_em: null, seq_dia4_em: null, seq_dia5_em: null, seq_dia7_em: null, ...o });
const nada = new Set<string>();

Deno.test("who gets what: timing, order, one per day, exits", () => {
  assertEquals(proximo(lead({ amostra_enviada_em: atras(2 * D - H) }), agora, nada), null, "not 2 days yet");
  assertEquals(proximo(lead({}), agora, nada), 2);
  assertEquals(proximo(lead({ amostra_enviada_em: null }), agora, nada), null, "no sample, nothing");
  assertEquals(proximo(lead({ unsubscribed_em: atras(H) }), agora, nada), null, "unsubscribed");
  assertEquals(proximo(lead({}), agora, new Set(["a@example.com"])), null, "already a member");
  assertEquals(proximo(lead({ amostra_enviada_em: atras(4 * D), seq_dia2_em: atras(2 * D) }), agora, nada), 4);
  assertEquals(proximo(lead({ amostra_enviada_em: atras(3 * D), seq_dia2_em: atras(D) }), agora, nada), null, "day 4 not due");
  assertEquals(proximo(lead({ amostra_enviada_em: atras(5 * D - H), seq_dia2_em: atras(3 * D), seq_dia4_em: atras(D) }), agora, nada), null, "day 5 not due");
  assertEquals(proximo(lead({ amostra_enviada_em: atras(5 * D), seq_dia2_em: atras(3 * D), seq_dia4_em: atras(D) }), agora, nada), 5);
  assertEquals(proximo(lead({ amostra_enviada_em: atras(6 * D), seq_dia2_em: atras(4 * D), seq_dia4_em: atras(2 * D), seq_dia5_em: atras(D) }), agora, nada), null, "day 7 not due");
  assertEquals(proximo(lead({ amostra_enviada_em: atras(7 * D), seq_dia2_em: atras(5 * D), seq_dia4_em: atras(3 * D), seq_dia5_em: atras(2 * D) }), agora, nada), 7);
  assertEquals(proximo(lead({ amostra_enviada_em: atras(9 * D), seq_dia2_em: atras(7 * D), seq_dia4_em: atras(5 * D), seq_dia5_em: atras(4 * D), seq_dia7_em: atras(2 * D) }), agora, nada), null, "all sent");
  // day 5 is new (2026-12-14): a lead between day 4 and day 7 gets day 5 first and day 7 the next day, never both
  assertEquals(proximo(lead({ amostra_enviada_em: atras(8 * D), seq_dia2_em: atras(6 * D), seq_dia4_em: atras(4 * D) }), agora, nada), 5, "5 before 7");
  assertEquals(proximo(lead({ amostra_enviada_em: atras(8 * D), seq_dia2_em: atras(6 * D), seq_dia4_em: atras(4 * D), seq_dia5_em: atras(H) }), agora, nada), null, "day 5 today, day 7 waits");
  assertEquals(proximo(lead({ amostra_enviada_em: atras(8 * D), seq_dia2_em: atras(6 * D), seq_dia4_em: atras(4 * D), seq_dia5_em: atras(D) }), agora, nada), 7);
  // a lead who finished the old sequence (day 7 = "the last e-mail") never gets day 5 afterwards
  assertEquals(proximo(lead({ amostra_enviada_em: atras(20 * D), seq_dia2_em: atras(18 * D), seq_dia4_em: atras(16 * D), seq_dia7_em: atras(13 * D) }), agora, nada), null, "no day 5 after day 7");
  // fell behind: 10 days, nothing sent → day 2 today; day 2 sent today → nothing more today
  assertEquals(proximo(lead({ amostra_enviada_em: atras(10 * D) }), agora, nada), 2);
  assertEquals(proximo(lead({ amostra_enviada_em: atras(10 * D), seq_dia2_em: atras(H) }), agora, nada), null, "never two on the same day");
  assertEquals(proximo(lead({ amostra_enviada_em: atras(10 * D), seq_dia2_em: atras(D) }), agora, nada), 4);
});

Deno.test("daily cap counts today's sends (Lisbon day)", () => {
  const ls = [lead({ seq_dia2_em: atras(H) }), lead({ seq_dia2_em: atras(2 * D), seq_dia4_em: atras(2 * H) }), lead({ seq_dia2_em: atras(D) }), lead({ seq_dia2_em: atras(3 * D), seq_dia4_em: atras(D), seq_dia5_em: atras(3 * H) })];
  assertEquals(enviadosHoje(ls, agora), 3);
});

const SITE = "https://provendrop.com", UUID_FALSO = "00000000-0000-4000-8000-000000000000"; // example token (all zeros), not a real one
for (const lingua of ["en", "pt"] as const) for (const dia of [2, 4, 5, 7] as const) {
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
  const t = (d: 2 | 4 | 5 | 7, l: "en" | "pt") => moldeSequencia(d, l, SITE, "x").text;
  assert(t(2, "en").includes("1–2 days") && t(2, "pt").includes("1–2 dias"));
  assert(!/in a day|num dia/.test(t(2, "en") + t(2, "pt")));
  assert(t(2, "en").includes("2 - Video prompt.txt") && t(2, "pt").includes("2 - Video prompt.txt"));
  assert(t(4, "en").includes("About 4h 15m") && t(4, "en").includes("about 2 minutes") && t(4, "pt").includes("Cerca de 4h 15m"));
  assert(t(7, "en").includes("€40 the first month (it includes the €25 joining fee), then €15 a month"));
  assert(t(7, "pt").includes("40 € no primeiro mês (inclui a taxa de adesão de 25 €), depois 15 € por mês"));
  assert(t(7, "en").includes("no minimum term") && t(7, "en").includes("Manage subscription") && t(7, "en").includes("until the end of the month you've paid for"));
  assert(t(7, "pt").includes("Não há período mínimo") && t(7, "pt").includes("até ao fim do mês que já pagaste"));
  // day 5 (2026-12-13): the three signals and the alert, button to the plans; day 7 lists products, signals and alerts
  assert(moldeSequencia(5, "en", SITE, "x").subject === "Know when to launch, and when to stop");
  assert(moldeSequencia(5, "pt", SITE, "x").subject === "Fica a saber quando lançar e quando parar");
  for (const x of ["Finding a collection is half the work. The other half is timing.", "📅 when its season peaks in each market, so you launch before the peak, not after it", "🔻 when its ads start dropping fast, so you stop in time", "🧭 how many stores already sell the same kind of product in its best market", "Save a collection and you get an alert in your morning e-mail when something changes.", "See how it works: https://provendrop.com/?utm_source=sample_email&utm_medium=email&utm_campaign=leads_dia5#plans"]) assert(t(5, "en").includes(x), x);
  for (const x of ["📅 quando é o pico da época em cada mercado", "🔻 quando os anúncios começam a cair depressa", "🧭 quantas lojas já vendem o mesmo tipo de produto", "Guarda uma coleção e recebes um alerta no teu e-mail da manhã", "Ver como funciona: https://provendrop.com/pt/?utm_source=sample_email&utm_medium=email&utm_campaign=leads_dia5#plans"]) assert(t(5, "pt").includes(x), x);
  assert(moldeSequencia(5, "en", SITE, "x").html.includes("<li style=\"margin:0 0 6px\">📅 when its season peaks"));
  for (const x of ["- Up to one new validated collection and one product a day, in your inbox and your member area", "- Single products with Low / Mid / High budget labels", "- A Launch Kit with every collection and with the product of the day, and signals and alerts on the collections you save"]) assert(t(7, "en").includes(x), x);
  for (const x of ["- Produtos individuais com etiquetas de orçamento Low / Mid / High", "- Um Launch Kit em cada coleção e no produto do dia, e sinais e alertas nas coleções que guardares"]) assert(t(7, "pt").includes(x), x);
  assert(!/with filters|com filtros/.test(t(7, "en") + t(7, "pt")));
  assert(moldeSequencia(2, "en", SITE, "x").subject === "From collection to live ad in 1–2 days");
});
