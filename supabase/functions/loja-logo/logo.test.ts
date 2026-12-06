// deno test supabase/functions/loja-logo/logo.test.ts
import { assertEquals } from "jsr:@std/assert@1";
import { logoDaLoja, type Meios } from "./logo.ts";

const PNG = (n: number) => { const b = new Uint8Array(n); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); return b; };
const JPG = (n: number) => { const b = new Uint8Array(n); b.set([0xff, 0xd8, 0xff, 0xe0]); return b; };
const WEBP = (n: number) => { const b = new Uint8Array(n); b.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]); return b; };
const TXT = (s: string) => new TextEncoder().encode(s.padEnd(40, " "));

function meios(sites: Record<string, Uint8Array>, reduzido: Uint8Array | null = WEBP(9_000)) {
  const guardados = new Map<string, { n: number; tipo: string }>(), pedidos: [string, boolean][] = [], apagados: string[] = [];
  let k = 0;
  const m: Meios = {
    ler: (url, max, cortar) => { pedidos.push([url, cortar]); const b = sites[url]; return Promise.resolve(!b ? null : b.length <= max ? b : cortar ? b.slice(0, max) : null); },
    guardar: (c, b, tipo) => { guardados.set(c, { n: b.length, tipo }); return Promise.resolve(); },
    reduzir: () => Promise.resolve(reduzido),
    apagar: (c) => { apagados.push(c); guardados.delete(c); return Promise.resolve(); },
    token: () => (++k).toString(16).padStart(32, "0"),
  };
  return { m, guardados, pedidos, apagados };
}
const L = "https://boa-loja.com/";

Deno.test("ícone pequeno: guardado tal como vem", async () => {
  const { m, guardados, pedidos } = meios({ [L]: TXT('<link rel="apple-touch-icon" href="/touch.png">'), [L + "touch.png"]: PNG(4_000) });
  const c = await logoDaLoja("boa-loja.com", m);
  assertEquals(c, "lojas/boa-loja.com-00000000000000000000000000000001.png");
  assertEquals([...guardados], [[c!, { n: 4_000, tipo: "image/png" }]]);
  assertEquals(pedidos[0], [L, true]);   // a página inicial é lida cortada, nunca recusada por ser grande
});

Deno.test("SVG nunca é guardado: passa ao candidato seguinte", async () => {
  const { m, guardados } = meios({ [L]: TXT('<link rel="icon" href="/logo.png">'), [L + "logo.png"]: TXT("<svg xmlns='http://www.w3.org/2000/svg'/>"), [L + "favicon.ico"]: (() => { const b = new Uint8Array(900); b.set([0, 0, 1, 0]); return b; })() });
  const c = await logoDaLoja("boa-loja.com", m);
  assertEquals(c?.endsWith(".ico"), true);
  assertEquals(guardados.size, 1);
});

Deno.test("antes de desistir: og:image, reduzido pelo Storage; o original não fica", async () => {
  const { m, guardados, apagados } = meios({ [L]: TXT('<meta property="og:image" content="https://cdn.boa-loja.com/partilha.jpg">'), "https://cdn.boa-loja.com/partilha.jpg": JPG(900_000) });
  const c = await logoDaLoja("boa-loja.com", m);
  assertEquals(c, "lojas/boa-loja.com-00000000000000000000000000000002.webp");
  assertEquals([...guardados], [[c!, { n: 9_000, tipo: "image/webp" }]]);
  assertEquals(apagados, ["lojas/tmp/boa-loja.com-00000000000000000000000000000001.jpg"]);
});

Deno.test("a redução falhou: nada fica guardado e a loja fica sem logo", async () => {
  const { m, guardados, apagados } = meios({ [L]: TXT('<meta property="og:image" content="/grande.png">'), [L + "grande.png"]: PNG(700_000) }, null);
  assertEquals(await logoDaLoja("boa-loja.com", m), null);
  assertEquals(guardados.size, 0);
  assertEquals(apagados.length, 1);
});

Deno.test("site que não responde ou sem imagens: sem logo, sem nada guardado", async () => {
  const a = meios({});
  assertEquals(await logoDaLoja("boa-loja.com", a.m), null);
  assertEquals(a.pedidos.map((p) => p[0]), [L, L + "apple-touch-icon.png", L + "favicon.ico"]);
  const b = meios({ [L]: TXT("<html>olá</html>"), [L + "favicon.ico"]: TXT("<!doctype html><html>404</html>") });
  assertEquals(await logoDaLoja("boa-loja.com", b.m), null);
  assertEquals(b.guardados.size, 0);
});

Deno.test("ficheiro maior do que o limite é recusado sem ser guardado", async () => {
  const { m, guardados } = meios({ [L]: TXT('<link rel="icon" href="/enorme.png">'), [L + "enorme.png"]: PNG(5_000_000) });
  assertEquals(await logoDaLoja("boa-loja.com", m), null);
  assertEquals(guardados.size, 0);
});

Deno.test("JPEG pequeno também é convertido (fica WebP); o original não fica", async () => {
  const { m, guardados, apagados } = meios({ [L]: TXT('<link rel="icon" href="/i.jpg">'), [L + "i.jpg"]: JPG(8_000) });
  const c = await logoDaLoja("boa-loja.com", m);
  assertEquals(c?.endsWith(".webp"), true);
  assertEquals([...guardados.keys()], [c!]);
  assertEquals(apagados.length, 1);
});
