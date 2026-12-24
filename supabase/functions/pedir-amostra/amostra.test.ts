// deno test --allow-env supabase/functions/pedir-amostra/amostra.test.ts
import { assert, assertEquals } from "jsr:@std/assert@1";
import { AMOSTRA, IMAGEM_CRIATIVO, moldeAmostra, moldeAmostraPt, PRECO_MES, RODAPE } from "./amostra.ts";

const PLANOS = "https://provendrop.com/?utm_source=sample_email#plans";
// the unsubscribe token is made up on each run (never a real one)
const TOKEN = crypto.randomUUID();
const CANCELAR = `https://provendrop.com/unsubscribe.html?t=${TOKEN}`;

Deno.test("sample e-mail: product type and numbers, never a store, a link to a store or the kit", () => {
  const m = moldeAmostra(PLANOS, CANCELAR);
  assertEquals(m.subject, "Your ProvenDrop sample collection");
  for (const parte of [m.html, m.text]) {
    assert(parte.includes("7.51 / 10") && parte.includes("8 Meta ads") && parte.includes("Spain") && parte.includes("334k") && parte.includes("6/6"));
    assert(!/<img(?![^>]*provendrop\.com)/i.test(parte), "no photo of the store: only the ProvenDrop logo");
    assert(!/\/collections\/|\.zip|zip_|myshopify|https?:\/\/(?!provendrop\.com)/i.test(parte), "no store link, no kit");
  }
  const links = [...m.html.matchAll(/href="([^"]+)"/g)].map((x) => x[1]);
  assertEquals(links, [PLANOS, CANCELAR]);
  assert(!m.html.includes("<script"));
  assert(Object.values(AMOSTRA).every((v) => !/https?:|www\./.test(v)));
});

Deno.test("sample e-mail: 2026-12-01 wording (still running on 12 Nov, three reasons, the kit, unsubscribe footer)", () => {
  const m = moldeAmostra(PLANOS, CANCELAR);
  for (const parte of [m.html, m.text]) {
    assert(!/approved on 12 Nov|no newsletter|only e-mail|Not available/i.test(parte));
    assert(parte.includes("still running on 12 Nov") && parte.includes("30 October"));
    assert(/8 reference photos/.test(parte) && /Creative prompt/.test(parte) && /Video prompt/.test(parte) && /Collection report/.test(parte));
    assert(parte.includes("Members see the store link.") && parte.includes("Up to one new collection and one new product every morning at 09:00."));
    assert(parte.includes("€37.95") && parte.includes("€119.95") && parte.includes("7.3") && parte.includes("7.2"));
    assert(parte.includes("We&#39;ll send you a few more e-mails about ProvenDrop. Unsubscribe anytime.") || parte.includes(RODAPE));
  }
  assert(m.text.includes(`Unsubscribe: ${CANCELAR}`));
  assert(/<a href="https:\/\/provendrop\.com\/unsubscribe\.html\?t=[0-9a-f-]{36}"[^>]*>Unsubscribe<\/a>/.test(m.html));
});

Deno.test("sample e-mail in PT-PT (origem pt): same collection, 'tu', video prompt in the kit, Portuguese unsubscribe", () => {
  const planos = "https://provendrop.com/pt/?utm_source=sample_email#plans";
  const cancelar = `https://provendrop.com/unsubscribe.html?l=pt&t=${TOKEN}`;
  const m = moldeAmostraPt(planos, cancelar);
  assertEquals(m.subject, "A tua coleção de exemplo da ProvenDrop");
  assert(m.html.startsWith('<!doctype html><html lang="pt-PT">'));
  for (const parte of [m.html, m.text]) {
    assert(parte.includes("Casacos de inverno para homem") && parte.includes("7,51 / 10") && parte.includes("8 anúncios na Meta") && parte.includes("Espanha"));
    assert(parte.includes("ainda a anunciar a 12 de novembro") && parte.includes("30 de outubro"));
    assert(/8 fotos de referência/.test(parte) && /Prompt para criativos/.test(parte) && /Prompt de vídeo/.test(parte) && /Relatório da coleção/.test(parte));
    assert(parte.includes("Os membros veem o link da loja.") && parte.includes("Até uma coleção e um produto novos todas as manhãs, às 09:00."));
    assert(parte.includes("Vamos enviar-te mais alguns e-mails sobre a ProvenDrop. Podes cancelar quando quiseres."));
    assert(!/\b(você|lhe|seu e-mail|sua área|Receba|Veja|Pode cancelar)\b/.test(parte), "tu, not você");
    assert(!/still running|\bthe store\b|Unsubscribe(?!\.html)|See the plans|Get today|Why it|Members see/i.test(parte), "no English left besides the prompt excerpt");
    assert(!/\/collections\/|\.zip|myshopify|https?:\/\/(?!provendrop\.com)/i.test(parte), "no store link, no kit");
  }
  const links = [...m.html.matchAll(/href="([^"]+)"/g)].map((x) => x[1]);
  assertEquals(links, [planos, cancelar.replace("&", "&amp;")]);
  assert(m.text.includes(`Cancelar subscrição: ${cancelar}`));
});

Deno.test("English sample e-mail unchanged by the Portuguese one", () => {
  const m = moldeAmostra(PLANOS, CANCELAR);
  assert(m.html.startsWith('<!doctype html><html lang="en">'));
  assertEquals(m.subject, "Your ProvenDrop sample collection");
});

Deno.test("sample e-mail: 2026-12-01 adjustments (score badge with its label, no 'Best market' row, price under the button)", () => {
  const en = moldeAmostra("https://provendrop.com/#plans", "https://provendrop.com/unsubscribe.html?t=x");
  const pt = moldeAmostraPt("https://provendrop.com/pt/#plans", "https://provendrop.com/unsubscribe.html?l=pt&t=x");
  const semTags = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
  assert(semTags(en.html).includes("ProvenDrop score 7.51 / 10") && semTags(pt.html).includes("Nota ProvenDrop 7,51 / 10"));
  for (const parte of [en.html, en.text, pt.html, pt.text]) assert(!/Best market|Melhor mercado/.test(parte));
  for (const parte of [en.html, en.text]) assert(parte.includes("Plans from €15/month · cancel anytime"));
  for (const parte of [pt.html, pt.text]) assert(parte.includes("Planos desde 15 €/mês · cancela quando quiseres"));
  assert(en.html.indexOf("Plans from") > en.html.indexOf("Get today"), "the price sits below the button");
  // the price in the e-mail is the one published on the site
  const config = Deno.readTextFileSync(new URL("../../../config.js", import.meta.url));
  assertEquals(config.match(/PRICE_MONTHLY:\s*"(\d+)"/)?.[1], PRECO_MES);
});

Deno.test("sample e-mail: one AI image made from the adapted prompt, hosted on the site, before the prompt excerpt", () => {
  const en = moldeAmostra(PLANOS, CANCELAR).html, pt = moldeAmostraPt(PLANOS, CANCELAR).html;
  for (const h of [en, pt]) {
    const imgs = h.match(/<img[^>]*>/gi) ?? [];
    assertEquals(imgs.length, 2, "the logo and the creative, nothing else");
    assert(imgs.every((i) => /src="https:\/\/provendrop\.com\//.test(i)));
    assert(imgs[1].includes(IMAGEM_CRIATIVO) && /alt="[^"]{20,}"/.test(imgs[1]));
  }
  assert(en.includes("Made with a prompt adapted from this collection&#39;s kit. No store photos.") || en.includes("Made with a prompt adapted from this collection's kit. No store photos."));
  assert(pt.includes("Feita com um prompt adaptado do kit desta coleção. Sem fotos de lojas."));
  assert(en.indexOf(IMAGEM_CRIATIVO) < en.indexOf("From the creative prompt of this collection"));
  // the file the e-mail points to is in the repository (the site serves it)
  const f = Deno.statSync(new URL("../../../assets/email/amostra-criativo.jpg", import.meta.url));
  assert(f.size > 20_000 && f.size < 200_000);
});
