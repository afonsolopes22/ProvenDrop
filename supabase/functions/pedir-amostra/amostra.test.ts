// deno test --allow-env supabase/functions/pedir-amostra/amostra.test.ts
import { assert, assertEquals } from "jsr:@std/assert@1";
import { AMOSTRA, moldeAmostra, RODAPE } from "./amostra.ts";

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

Deno.test("sample e-mail: 2026-11-30 wording (no video prompt, no 'still running', unsubscribe footer)", () => {
  const m = moldeAmostra(PLANOS, CANCELAR);
  for (const parte of [m.html, m.text]) {
    assert(!/video prompt/i.test(parte) && !/still running/i.test(parte) && !/no newsletter|only e-mail/i.test(parte));
    assert(parte.includes("Approved on 12 Nov"));
    assert(/reference photos, a creative prompt and the report/.test(parte));
    assert(parte.includes("We&#39;ll send you a few more e-mails about ProvenDrop. Unsubscribe anytime.") || parte.includes(RODAPE));
  }
  assert(m.text.includes(`Unsubscribe: ${CANCELAR}`));
  assert(/<a href="https:\/\/provendrop\.com\/unsubscribe\.html\?t=[0-9a-f-]{36}"[^>]*>Unsubscribe<\/a>/.test(m.html));
});
