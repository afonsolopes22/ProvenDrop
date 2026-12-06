// deno test supabase/functions/loja-logo/rede.test.ts
import { assertEquals } from "jsr:@std/assert@1";
import { ler } from "./rede.ts";

type Resposta = { status?: number; location?: string; corpo?: Uint8Array };
function rede(mapa: Record<string, Resposta>) {
  const pedidos: string[] = [];
  const pedir = ((url: string | URL | Request, init?: RequestInit) => {
    pedidos.push(String(url));
    assertEquals(init?.redirect, "manual");   // nunca se deixa o fetch seguir redirecionamentos sozinho
    const r = mapa[String(url)];
    if (!r) return Promise.reject(new TypeError("sem resposta"));
    return Promise.resolve(new Response((r.corpo ?? null) as BodyInit | null, { status: r.status ?? 200, headers: r.location ? { location: r.location } : {} }));
  }) as typeof fetch;
  return { pedir, pedidos };
}
const B = (n: number) => new Uint8Array(n).fill(7);

Deno.test("lê um endereço público e segue redirecionamentos públicos (também relativos)", async () => {
  const { pedir, pedidos } = rede({ "https://boa-loja.com/a.png": { status: 301, location: "https://cdn.boa-loja.com/a.png" }, "https://cdn.boa-loja.com/a.png": { status: 302, location: "/b.png" }, "https://cdn.boa-loja.com/b.png": { corpo: B(100) } });
  assertEquals((await ler("https://boa-loja.com/a.png", 1000, false, pedir))?.length, 100);
  assertEquals(pedidos, ["https://boa-loja.com/a.png", "https://cdn.boa-loja.com/a.png", "https://cdn.boa-loja.com/b.png"]);
});

Deno.test("redirecionamento para um endereço interno: o destino NUNCA é pedido", async () => {
  for (const destino of ["https://169.254.169.254/latest/meta-data", "http://boa-loja.com/a.png", "https://localhost/x", "https://abc.supabase.co/storage/v1/object/x", "https://10.0.0.8/x"]) {
    const { pedir, pedidos } = rede({ "https://boa-loja.com/a.png": { status: 302, location: destino }, [destino]: { corpo: B(10) } });
    assertEquals(await ler("https://boa-loja.com/a.png", 1000, false, pedir), null, destino);
    assertEquals(pedidos, ["https://boa-loja.com/a.png"], destino);
  }
});

Deno.test("um endereço que não é público nem chega a ser pedido", async () => {
  const { pedir, pedidos } = rede({ "http://boa-loja.com/a.png": { corpo: B(10) } });
  assertEquals(await ler("http://boa-loja.com/a.png", 1000, false, pedir), null);
  assertEquals(await ler("https://127.0.0.1/a.png", 1000, false, pedir), null);
  assertEquals(pedidos, []);
});

Deno.test("no máximo três redirecionamentos; sem Location desiste", async () => {
  const voltas: Record<string, Resposta> = {};
  for (let i = 0; i < 6; i++) voltas[`https://boa-loja.com/${i}`] = { status: 302, location: `https://boa-loja.com/${i + 1}` };
  const a = rede(voltas);
  assertEquals(await ler("https://boa-loja.com/0", 1000, false, a.pedir), null);
  assertEquals(a.pedidos.length, 4);
  const b = rede({ "https://boa-loja.com/a": { status: 302 } });
  assertEquals(await ler("https://boa-loja.com/a", 1000, false, b.pedir), null);
});

Deno.test("maior do que o limite: recusado, ou cortado quando se pede", async () => {
  const { pedir } = rede({ "https://boa-loja.com/g": { corpo: B(5000) } });
  assertEquals(await ler("https://boa-loja.com/g", 1000, false, pedir), null);
  assertEquals((await ler("https://boa-loja.com/g", 1000, true, pedir))?.length, 1000);
  assertEquals((await ler("https://boa-loja.com/g", 5000, false, pedir))?.length, 5000);
});

Deno.test("erro do site, resposta vazia ou sem rede: null, nunca uma exceção", async () => {
  const { pedir } = rede({ "https://boa-loja.com/404": { status: 404, corpo: B(10) }, "https://boa-loja.com/vazio": { corpo: new Uint8Array(0) } });
  assertEquals(await ler("https://boa-loja.com/404", 1000, false, pedir), null);
  assertEquals(await ler("https://boa-loja.com/vazio", 1000, false, pedir), null);
  assertEquals(await ler("https://boa-loja.com/caiu", 1000, false, pedir), null);
});
