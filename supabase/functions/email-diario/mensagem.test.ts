// deno test supabase/functions/email-diario/mensagem.test.ts
// O e-mail diário: o mesmo para todos; quem é do plano Click leva, no fim, a linha do grupo de WhatsApp.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { type Item, LINHA_CLICK, mensagemDiaria } from "./mensagem.ts";

const item = (m: Partial<Item>): Item => ({
  ordem: 1, nicho: "roupa feminina", colecao: "Knit Sweaters", mercado_destaque: "ES", paises_ads: ["ES"], estado: "aprovada",
  alcance_eu: 210000, anuncios_ativos: 28, anuncios_meta: 28, anuncios_google: 3, dias_ativo: 12, data_inicio: null,
  zip_url: null, zip_path: "kits/x.zip", kit_pronto: true, veredito: "🟢 ANUNCIAR (ES)", loja: "Loja", link_colecao: "https://loja.example/collections/knit",
  porque_funciona: "Knitwear at €40–60 with 28 Meta ads in Spain.", ...m,
});
const itens = [item({}), item({ ordem: 2, colecao: "Laundry Baskets", nicho: "house decor", estado: "nova", veredito: "🟡 OBSERVAR" })];
const ctx = { ddmm: "04/12", hoje: "Friday, 4 December", appUrl: "https://provendrop.com/app.html" };

Deno.test("o e-mail de um Click acaba com a linha do grupo de WhatsApp; o de um direto não a tem", () => {
  assertEquals(LINHA_CLICK, "You also get this list in the Click WhatsApp group.");
  const direto = mensagemDiaria(itens, { ...ctx, click: false }), click = mensagemDiaria(itens, { ...ctx, click: true });
  assert(click.text.includes(LINHA_CLICK) && click.html.includes(LINHA_CLICK));
  assert(!direto.text.includes(LINHA_CLICK) && !direto.html.includes(LINHA_CLICK));
  assert(!/WhatsApp/.test(direto.text + direto.html));
  // no fim: depois da última coleção
  assert(click.text.indexOf(LINHA_CLICK) > click.text.indexOf("Laundry Baskets"));
  assert(click.html.indexOf(LINHA_CLICK) > click.html.indexOf("Laundry Baskets"));
});

Deno.test("o resto do e-mail é igual para os dois planos: assunto, coleções, estados e botão", () => {
  const direto = mensagemDiaria(itens, { ...ctx, click: false }), click = mensagemDiaria(itens, { ...ctx, click: true });
  assertEquals(click.subject, direto.subject);
  assertEquals(direto.subject, "ProvenDrop · 04/12: 2 collections today");
  assertEquals(click.text.replace("\n\n" + LINHA_CLICK, ""), direto.text);
  for (const m of [direto, click]) {
    assert(m.text.includes("🟢 Knit Sweaters · Women's fashion · ES"));
    assert(m.text.includes("new · confirmation tomorrow"));
    assert(m.text.includes("Open today's collections: https://provendrop.com/app.html"));
    assert(m.text.includes("Why it's working: Knitwear"));
    assert(!/loja\.example|Loja/.test(m.text + m.html), "nunca a loja nem o link");
  }
});

Deno.test("nenhum texto em português nos dois e-mails", () => {
  for (const click of [false, true]) {
    const m = mensagemDiaria(itens, { ...ctx, click });
    assertEquals(/[ãõçáéíóú]/i.test(m.subject + m.text + m.html), false);
    assertEquals(/\b(coleç|hoje|grupo da|lista di|também recebes|área de membros)\b/i.test(m.subject + m.text + m.html), false);
  }
});

// ── "Alerts on your saved collections" (2026-12-12): só para quem tem alertas; os outros recebem o e-mail de sempre ──
const alertas = [
  { nome: "Linen summer dresses", texto: "dropping fast: 28 → 17 ads in 3 days", url: "https://provendrop.com/app.html?c=ABC123" },
  { nome: "Quilted <jackets>", texto: "competition rose to High (11 stores in FR, +4)", url: "https://provendrop.com/app.html?c=DEF456" },
];

Deno.test("sem alertas (em falta ou lista vazia) o e-mail é exatamente o mesmo, sem a secção", () => {
  for (const click of [false, true]) {
    const base = mensagemDiaria(itens, { ...ctx, click }), vazio = mensagemDiaria(itens, { ...ctx, click, alertas: [] });
    assertEquals(vazio, base);
    assertEquals(/Alerts|Saved/.test(base.text + base.html), false);
  }
});

Deno.test("com alertas: a secção vem depois da lista (e da linha do Click) e antes do rodapé; o resto não muda", () => {
  for (const click of [false, true]) {
    const base = mensagemDiaria(itens, { ...ctx, click }), m = mensagemDiaria(itens, { ...ctx, click, alertas });
    assertEquals(m.subject, base.subject);
    const sec = "\n\nAlerts on your saved collections\n" +
      "• Linen summer dresses — dropping fast: 28 → 17 ads in 3 days\n  https://provendrop.com/app.html?c=ABC123\n" +
      "• Quilted <jackets> — competition rose to High (11 stores in FR, +4)\n  https://provendrop.com/app.html?c=DEF456";
    assertEquals(m.text.replace(sec, ""), base.text);
    assert(m.text.indexOf(sec) > m.text.indexOf(click ? LINHA_CLICK : "Laundry Baskets") && m.text.indexOf(sec) < m.text.indexOf("List of Friday"));
    assert(m.html.includes('<a href="https://provendrop.com/app.html?c=ABC123"'));
    assert(m.html.includes("Quilted &lt;jackets&gt;</a> — competition rose to High (11 stores in FR, +4)"), "o nome é escapado");
    assert(m.html.indexOf("Alerts on your saved collections") > m.html.indexOf("Laundry Baskets") && m.html.indexOf("Alerts on your saved collections") < m.html.indexOf("List of Friday"));
    assertEquals(/[ãõçáéíóú]/i.test(m.text + m.html), false);
    assertEquals(/No alerts|more in your Saved/.test(m.text + m.html), false);
  }
});

Deno.test("mais de 10 alertas: 10 linhas e \"+N more in your Saved\"", () => {
  const muitos = Array.from({ length: 13 }, (_, i) => ({ nome: `Collection ${i + 1}`, texto: "stopped advertising", url: `https://provendrop.com/app.html?c=ID${i}` }));
  const m = mensagemDiaria(itens, { ...ctx, click: false, alertas: muitos });
  assertEquals((m.text.match(/^• /gm) ?? []).length, 10);
  assertEquals((m.html.match(/— stopped advertising/g) ?? []).length, 10);
  assert(m.text.includes("\n+3 more in your Saved\n") && m.html.includes("+3 more in your Saved"));
  const dez = mensagemDiaria(itens, { ...ctx, click: false, alertas: muitos.slice(0, 10) });
  assertEquals(/more in your Saved/.test(dez.text + dez.html), false);
});
