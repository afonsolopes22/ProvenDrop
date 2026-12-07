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
