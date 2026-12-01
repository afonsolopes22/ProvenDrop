// deno test --allow-read supabase/functions/_shared/teste.test.ts
import { assert, assertEquals } from "jsr:@std/assert@1";
import { deContaDeTeste, emailsDeTeste, semTeste } from "./teste.ts";

const MEMBROS = [
  { email: "real@example.com", is_test: false },
  { email: "Teste.Um@Example.com", is_test: true },
  { email: "antigo@example.com" },            // linha lida antes de a coluna existir
  { email: "teste.dois@example.com", is_test: true },
  { email: "nulo@example.com", is_test: null },
];

Deno.test("semTeste: só as contas marcadas ficam de fora", () => {
  assertEquals(semTeste(MEMBROS).map((m) => m.email), ["real@example.com", "antigo@example.com", "nulo@example.com"]);
});

Deno.test("emailsDeTeste e deContaDeTeste: comparação sem maiúsculas nem espaços", () => {
  const t = emailsDeTeste(MEMBROS);
  assertEquals([...t].sort(), ["teste.dois@example.com", "teste.um@example.com"]);
  assert(deContaDeTeste(" teste.um@example.com ", t) && deContaDeTeste("TESTE.DOIS@example.com", t));
  assert(!deContaDeTeste("real@example.com", t) && !deContaDeTeste(null, t) && !deContaDeTeste("", t));
});

// As três consultas que escolhem a quem escrever ou quem listar têm de excluir as contas de teste no próprio pedido.
const FILTRO = '.eq("is_test", false)';
const fonte = (rel: string) => Deno.readTextFileSync(new URL(rel, import.meta.url)).replace(/\r\n/g, "\n");
const consulta = (codigo: string, inicio: string) => { const i = codigo.indexOf(inicio); assert(i >= 0, inicio); return codigo.slice(i, codigo.indexOf(";", i)); };

Deno.test("e-mail diário: os destinatários excluem as contas de teste", () => {
  assert(consulta(fonte("../email-diario/index.ts"), 'const subs = await admin.from("subscritores").select("email")').includes(FILTRO));
});

Deno.test("boas-vindas (stripe-webhook): o reenvio exclui as contas de teste", () => {
  const c = fonte("../stripe-webhook/index.ts");
  assert(consulta(c, 'const q = await admin.from("subscritores").select(CAMPOS)\n    .is("boas_vindas_em", null)').includes(FILTRO));
});

Deno.test("admin Click: as duas listas excluem as contas de teste", () => {
  const c = fonte("../admin-click/index.ts");
  const listas = c.split('const q = await admin.from("subscritores")').slice(1).map((x) => x.slice(0, x.indexOf(";")));
  assertEquals(listas.length, 2);
  assert(listas.every((l) => l.includes(FILTRO)));
});

Deno.test("reconciliação: usa as funções de contas de teste nas divergências e nas contagens", () => {
  const c = fonte("../reconciliar/index.ts");
  assert(c.includes("emailsDeTeste(") && c.includes("semTeste(") && c.includes("deContaDeTeste(") && c.includes("contas_teste"));
});
