import { assertEquals, assert } from "jsr:@std/assert@1";
import { subscricaoMorta, textoPush } from "./push.ts";

Deno.test("textoPush: número de coleções, sem nomes, abre /today", () => {
  const p = textoPush(3, "2026-12-20");
  assertEquals(p.url, "/today");
  assert(p.body.startsWith("3 new collections are"));
  assertEquals(p.tag, "provendrop-2026-12-20");
  assert(textoPush(1, "x").body.startsWith("1 new collection is"));
});
Deno.test("subscricaoMorta: só 404 e 410", () => {
  assert(subscricaoMorta(404)); assert(subscricaoMorta(410));
  assert(!subscricaoMorta(500)); assert(!subscricaoMorta(429)); assert(!subscricaoMorta(undefined));
});
