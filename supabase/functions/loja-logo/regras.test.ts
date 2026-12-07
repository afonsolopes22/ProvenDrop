// deno test supabase/functions/loja-logo/regras.test.ts
import { assertEquals } from "jsr:@std/assert@1";
import { caminhoLogo, candidatos, dominioValido, enderecoPublico, ipPublico, ipsDaResposta, limiteValido, mesmoSegredo, precisaReduzir, tentarAntesDe, tipoImagem, urlPublica, urlReduzida } from "./regras.ts";

const bytes = (inicio: number[], n = 32) => { const b = new Uint8Array(n); b.set(inicio); return b; };
const txt = (s: string) => new TextEncoder().encode(s.padEnd(32, " "));

Deno.test("só PNG, JPEG, WebP e ICO; SVG e HTML nunca", () => {
  assertEquals(tipoImagem(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), { ext: "png", tipo: "image/png" });
  assertEquals(tipoImagem(bytes([0xff, 0xd8, 0xff, 0xe0]))?.ext, "jpg");
  assertEquals(tipoImagem(bytes([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]))?.ext, "webp");
  assertEquals(tipoImagem(bytes([0, 0, 1, 0, 1, 0]))?.ext, "ico");
  assertEquals(tipoImagem(txt("<svg xmlns='http://www.w3.org/2000/svg'></svg>")), null);
  assertEquals(tipoImagem(txt("<?xml version='1.0'?><svg></svg>")), null);
  assertEquals(tipoImagem(txt("<!doctype html><html>404</html>")), null);
  assertEquals(tipoImagem(new Uint8Array(0)), null);
  assertEquals(tipoImagem(null), null);
});

Deno.test("domínio como em public.lojas", () => {
  assertEquals(dominioValido("boa-loja.com"), true);
  assertEquals(dominioValido("shop.boa-loja.co.uk"), true);
  for (const mau of ["", "localhost", "Boa-Loja.com", "boa loja.com", "boa-loja.com/x", "https://boa-loja.com", "-a.com", "a..com", null]) assertEquals(dominioValido(mau), false);
});

Deno.test("só https para nomes públicos", () => {
  assertEquals(enderecoPublico("https://boa-loja.com/favicon.ico"), true);
  assertEquals(enderecoPublico("https://cdn.shopify.com/s/files/1/logo.png?v=1"), true);
  for (const mau of ["http://boa-loja.com/a.png", "https://127.0.0.1/a.png", "https://10.0.0.5/a.png", "https://[::1]/a.png", "https://localhost/a.png", "https://intranet/a.png",
    "https://servidor.internal/a.png", "https://boa-loja.com:8443/a.png", "https://u:p@boa-loja.com/a.png", "https://abc.supabase.co/storage/v1/object/x", "file:///etc/passwd", "data:image/png;base64,AAAA", "", null]) {
    assertEquals(enderecoPublico(mau), false, String(mau));
  }
});

Deno.test("candidatos: apple-touch-icon, ícone maior, caminhos habituais e por fim og:image", () => {
  const html = `<link rel="stylesheet" href="/a.css">
    <link rel="icon" sizes="32x32" href="//cdn.boa-loja.com/p32.png?v=1&amp;x=2">
    <LINK REL='shortcut icon' sizes='192x192' href='/p192.png'>
    <link rel="apple-touch-icon" href="/touch.png">
    <link rel="icon" href="/logo.svg"><link rel="mask-icon" href="/m.png"><link rel="icon" href="http://inseguro.com/i.png">
    <meta property="og:image" content="https://cdn.boa-loja.com/partilha.jpg"><meta name="twitter:image" content="/tw.png">
    <meta property="og:image" content="https://cdn.boa-loja.com/desenho.svg">`;
  assertEquals(candidatos(html, "https://boa-loja.com/"), [
    "https://boa-loja.com/touch.png", "https://boa-loja.com/p192.png", "https://cdn.boa-loja.com/p32.png?v=1&x=2",
    "https://boa-loja.com/apple-touch-icon.png", "https://boa-loja.com/favicon.ico", "https://cdn.boa-loja.com/partilha.jpg", "https://boa-loja.com/tw.png"]);
});

Deno.test("candidatos: sem página, só os caminhos habituais; nunca um endereço interno", () => {
  assertEquals(candidatos("", "https://boa-loja.com/"), ["https://boa-loja.com/apple-touch-icon.png", "https://boa-loja.com/favicon.ico"]);
  assertEquals(candidatos(null, "https://boa-loja.com/"), ["https://boa-loja.com/apple-touch-icon.png", "https://boa-loja.com/favicon.ico"]);
  const mau = `<link rel="icon" href="https://169.254.169.254/latest/meta-data"><meta property="og:image" content="https://localhost/x.png">`;
  assertEquals(candidatos(mau, "https://boa-loja.com/"), ["https://boa-loja.com/apple-touch-icon.png", "https://boa-loja.com/favicon.ico"]);
  assertEquals(candidatos('<link rel="icon" href="/a.png">'.repeat(30).replace(/a\.png/g, () => `${Math.random()}.png`), "https://boa-loja.com/").length, 8);
});

Deno.test("caminho e endereços do logo no bucket fotos", () => {
  const SB = "https://maljrfgnnhtrjunnwlre.supabase.co", t = "0123456789abcdef0123456789abcdef";
  const c = caminhoLogo("boa-loja.com", t, "png");
  assertEquals(c, `lojas/boa-loja.com-${t}.png`);
  // o mesmo formato que a restrição de lojas.logo_url (migração 0032)
  assertEquals(/^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/fotos\/lojas\/[a-z0-9.-]+-[0-9a-f]{32}\.(png|jpg|webp|ico)$/.test(urlPublica(SB + "/", c)), true);
  assertEquals(urlReduzida(SB, c), `${SB}/storage/v1/render/image/public/fotos/${c}?width=160&height=160&resize=contain&quality=80`);
});

Deno.test("converter o que pesa mais do que um ícone e todos os JPEG; um ICO nunca", () => {
  assertEquals(precisaReduzir(20_000, "png"), false);
  assertEquals(precisaReduzir(20_000, "webp"), false);
  assertEquals(precisaReduzir(20_000, "jpg"), true);
  assertEquals(precisaReduzir(90_000, "png"), true);
  assertEquals(precisaReduzir(900_000, "jpg"), true);
  assertEquals(precisaReduzir(200_000, "ico"), false);
});

Deno.test("nova tentativa só passada uma semana", () => {
  assertEquals(tentarAntesDe(new Date("2026-12-10T12:00:00Z")), "2026-12-03T12:00:00.000Z");
});

Deno.test("limite por chamada entre 1 e 25", () => {
  assertEquals([limiteValido(undefined), limiteValido("x"), limiteValido(0), limiteValido(5), limiteValido(999)], [10, 10, 10, 5, 25]);
});

Deno.test("segredo em tempo constante; sem segredo configurado nada passa", async () => {
  assertEquals(await mesmoSegredo("abc", "abc"), true);
  assertEquals(await mesmoSegredo("abd", "abc"), false);
  assertEquals(await mesmoSegredo("", ""), false);
  assertEquals(await mesmoSegredo(null, "abc"), false);
});

Deno.test("IPv4: privados, loopback, link-local/metadados, CGNAT e reservados são recusados", () => {
  for (const bom of ["93.184.216.34", "8.8.8.8", "1.1.1.1", "172.15.0.1", "172.32.0.1", "100.63.0.1", "100.128.0.1", "169.253.0.1", "192.167.1.1", "223.255.255.254"]) assertEquals(ipPublico(bom), true, bom);
  for (const mau of ["10.0.0.1", "10.255.255.255", "127.0.0.1", "127.9.9.9", "169.254.169.254", "169.254.0.1", "172.16.0.1", "172.31.255.255", "192.168.0.1", "100.64.0.1", "100.127.255.255",
    "0.0.0.0", "0.1.2.3", "192.0.0.8", "192.0.2.1", "198.18.0.1", "198.19.255.255", "198.51.100.7", "203.0.113.7", "224.0.0.1", "239.1.1.1", "240.0.0.1", "255.255.255.255"]) assertEquals(ipPublico(mau), false, mau);
});

Deno.test("IPv6: loopback, ULA, link-local, multicast e os que trazem um IPv4 interno são recusados", () => {
  for (const bom of ["2606:4700:4700::1111", "2a00:1450:4003:80e::200e", "2001:4860:4860::8888", "::ffff:93.184.216.34", "64:ff9b::8.8.8.8", "2002:0808:0808::1"]) assertEquals(ipPublico(bom), true, bom);
  for (const mau of ["::1", "::", "fc00::1", "fd00:ec2::254", "fdff:ffff::1", "fe80::1", "fe80::1%eth0", "febf::1", "fec0::1", "ff02::1", "2001:db8::1", "2001:0:4136:e378::1",
    "::ffff:10.0.0.1", "::ffff:127.0.0.1", "::ffff:169.254.169.254", "::ffff:a9fe:a9fe", "::10.0.0.1", "::93.184.216.34", "64:ff9b::10.0.0.1", "64:ff9b::169.254.169.254", "2002:0a00:0001::1", "2002:a9fe:a9fe::1",
    "[::1]", "4000::1", "100::1"]) assertEquals(ipPublico(mau), false, mau);
});

Deno.test("o que não é um IP é recusado", () => {
  for (const mau of ["", null, undefined, "boa-loja.com", "1.2.3", "1.2.3.4.5", "256.1.1.1", "1.2.3.4/8", "0x7f.0.0.1", "2130706433", "1:2:3", ":::1", "g::1", "1::2::3", "12345::1"]) assertEquals(ipPublico(mau as string), false, String(mau));
});

Deno.test("resposta do DNS por HTTPS: só os registos A e AAAA", () => {
  assertEquals(ipsDaResposta({ Status: 0, Answer: [{ type: 5, data: "shops.exemplo.com." }, { type: 1, data: "93.184.216.34" }, { type: 28, data: "2606:2800:220:1::1" }] }), ["93.184.216.34", "2606:2800:220:1::1"]);
  assertEquals(ipsDaResposta({ Status: 3 }), []);
  assertEquals(ipsDaResposta({ Status: 0 }), []);
  assertEquals(ipsDaResposta(null), []);
});
