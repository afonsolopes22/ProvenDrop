import { assertEquals } from "jsr:@std/assert@1";
import { eventosPresos } from "./eventos_presos.ts";

const AGORA = Date.parse("2026-12-06T06:30:00Z");
const ha = (min: number) => new Date(AGORA - min * 60e3).toISOString();
const real = () => Promise.resolve(true);

Deno.test("evento real por processar há mais de 1 hora → entra no alerta", async () => {
  const r = await eventosPresos([{ id: "evt_a", tipo: "invoice.paid", recebido_em: ha(61) }], AGORA, real);
  assertEquals(r.map((e) => e.id), ["evt_a"]);
});

Deno.test("há menos de 1 hora (o Stripe ainda pode repetir) → não alerta", async () => {
  assertEquals(await eventosPresos([{ id: "evt_a", tipo: "invoice.paid", recebido_em: ha(59) }], AGORA, real), []);
});

Deno.test("evento de teste, ou que o Stripe não conhece neste modo → nunca alerta", async () => {
  const linhas = [{ id: "evt_teste", tipo: "invoice.paid", recebido_em: ha(600) }, { id: "evt_fora", tipo: "invoice.paid", recebido_em: ha(600) }, { id: "evt_real", tipo: "customer.subscription.created", recebido_em: ha(120) }];
  const modo: Record<string, boolean | null> = { evt_teste: false, evt_fora: null, evt_real: true };
  const r = await eventosPresos(linhas, AGORA, (id) => Promise.resolve(modo[id]));
  assertEquals(r.map((e) => e.id), ["evt_real"]);
});

Deno.test("sem eventos por processar → nada", async () => {
  assertEquals(await eventosPresos([], AGORA, real), []);
});

Deno.test("o erro guardado acompanha o evento até ao alerta", async () => {
  const r = await eventosPresos([{ id: "evt_a", tipo: "invoice.paid", recebido_em: ha(90), erro: "[23505] duplicate key" }], AGORA, real);
  assertEquals(r[0].erro, "[23505] duplicate key");
});
