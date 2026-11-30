// deno test --allow-env supabase/functions/pedir-amostra/amostra.test.ts
import { assert, assertEquals } from "jsr:@std/assert@1";
import { AMOSTRA, moldeAmostra } from "./amostra.ts";

Deno.test("sample e-mail: product type and numbers, never a store, a link to a store or the kit", () => {
  const m = moldeAmostra("https://provendrop.com/?utm_source=sample_email#plans");
  assertEquals(m.subject, "Your ProvenDrop sample collection");
  for (const parte of [m.html, m.text]) {
    assert(parte.includes("Men's winter jackets") || parte.includes("Men&#39;s winter jackets"));
    assert(parte.includes("7.51 / 10") && parte.includes("8 Meta ads still running") && parte.includes("Spain"));
    assert(!/\/collections\/|\.zip|zip_|myshopify|https?:\/\/(?!provendrop\.com)/i.test(parte), "no store link, no kit");
  }
  const links = [...m.html.matchAll(/href="([^"]+)"/g)].map((x) => x[1]);
  assertEquals(links, ["https://provendrop.com/?utm_source=sample_email#plans"]);
  assert(!m.html.includes("<script"));
  assert(Object.values(AMOSTRA).every((v) => !/https?:|www\./.test(v)));
});
