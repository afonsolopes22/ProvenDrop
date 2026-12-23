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

Deno.test("textoPush com um produto na lista: conta os dois tipos; sem produtos, o texto de sempre", () => {
  assert(textoPush(2, "x", 1).body.startsWith("1 new collection and 1 new product are in ProvenDrop"));
  assert(textoPush(1, "x", 1).body.startsWith("1 new product is in ProvenDrop"));
  assert(textoPush(5, "x", 1).body.startsWith("4 new collections and 1 new product are"));
  assert(textoPush(3, "x").body.startsWith("3 new collections are") && textoPush(3, "x", 0).title === "Today's collections are ready");
});
