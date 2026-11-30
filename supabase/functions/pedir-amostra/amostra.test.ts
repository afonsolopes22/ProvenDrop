// deno test --allow-env supabase/functions/pedir-amostra/amostra.test.ts
import { assert, assertEquals } from "jsr:@std/assert@1";
import { AMOSTRA, moldeAmostra, moldeAmostraPt, RODAPE } from "./amostra.ts";

const PLANOS = "https://provendrop.com/?utm_source=sample_email#plans";
const CANCELAR = "https://provendrop.com/unsubscribe.html?t=0b0c4c1e-1f53-4a39-9d55-2b1d7b4c6a11";

Deno.test("sample e-mail: product type and numbers, never a store, a link to a store or the kit", () => {
  const m = moldeAmostra(PLANOS, CANCELAR);
  assertEquals(m.subject, "Your ProvenDrop sample collection");
  for (const parte of [m.html, m.text]) {
    assert(parte.includes("7.51 / 10") && parte.includes("8 Meta ads running") && parte.includes("Spain"));
    assert(!/\/collections\/|\.zip|zip_|myshopify|https?:\/\/(?!provendrop\.com)/i.test(parte), "no store link, no kit");
  }
  const links = [...m.html.matchAll(/href="([^"]+)"/g)].map((x) => x[1]);
  assertEquals(links, [PLANOS, CANCELAR]);
  assert(!m.html.includes("<script"));
  assert(Object.values(AMOSTRA).every((v) => !/https?:|www\./.test(v)));
});

Deno.test("sample e-mail: 2026-11-30 wording (kit with the video prompt, no 'still running', unsubscribe footer)", () => {
  const m = moldeAmostra(PLANOS, CANCELAR);
  for (const parte of [m.html, m.text]) {
    assert(!/still running/i.test(parte) && !/no newsletter|only e-mail/i.test(parte));
    assert(parte.includes("Approved on 12 Nov"));
    assert(/reference photos, a creative prompt, a video prompt and the report/.test(parte));
    assert(parte.includes("We&#39;ll send you a few more e-mails about ProvenDrop. Unsubscribe anytime.") || parte.includes(RODAPE));
  }
  assert(m.text.includes(`Unsubscribe: ${CANCELAR}`));
  assert(/<a href="https:\/\/provendrop\.com\/unsubscribe\.html\?t=[0-9a-f-]{36}"[^>]*>Unsubscribe<\/a>/.test(m.html));
});

Deno.test("sample e-mail in PT-PT (origem pt): same collection, 'tu', video prompt in the kit, Portuguese unsubscribe", () => {
  const planos = "https://provendrop.com/pt/?utm_source=sample_email#plans";
  const cancelar = "https://provendrop.com/unsubscribe.html?l=pt&t=0b0c4c1e-1f53-4a39-9d55-2b1d7b4c6a11";
  const m = moldeAmostraPt(planos, cancelar);
  assertEquals(m.subject, "A tua coleção de exemplo da ProvenDrop");
  assert(m.html.startsWith('<!doctype html><html lang="pt-PT">'));
  for (const parte of [m.html, m.text]) {
    assert(parte.includes("Casacos de inverno para homem") && parte.includes("7,51 / 10") && parte.includes("8 anúncios na Meta a correr") && parte.includes("Espanha"));
    assert(parte.includes("Aprovada a 12 de novembro"));
    assert(/fotos de referência, um prompt para criativos, um prompt de vídeo e o relatório/.test(parte));
    assert(parte.includes("Vamos enviar-te mais alguns e-mails sobre a ProvenDrop. Podes cancelar quando quiseres."));
    assert(!/\b(você|lhe|seu e-mail|sua área|Receba|Veja|Pode cancelar)\b/.test(parte), "tu, not você");
    assert(!/still running|\bthe store\b|Unsubscribe(?!\.html)|See the plans/i.test(parte), "no English left");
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
