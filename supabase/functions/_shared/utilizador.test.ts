// Criação do login com eventos simultâneos da mesma compra (utilizador.ts). Auth em memória.
import { assertEquals, assertRejects } from "jsr:@std/assert@1";
import { garantirUtilizador, type DepsUtilizador, type ErroAuth } from "./utilizador.ts";

/** Auth falso com a corrida verdadeira: quem chega durante a criação de outro recebe um erro de duplicado. */
function auth(o: { erroDuplicado?: ErroAuth; avariado?: boolean; semFuncaoSql?: boolean } = {}) {
  const m = { utilizadores: new Map<string, string>(), aCriar: new Set<string>(), criacoes: 0, links: 0 };
  const deps: DepsUtilizador = {
    criar: async (email) => {
      if (o.avariado) return { id: null, erro: { message: "Database error saving new user" } };
      if (m.utilizadores.has(email) || m.aCriar.has(email)) {
        await new Promise((r) => setTimeout(r, 5)); // o duplicado só responde depois de o primeiro gravar
        return { id: null, erro: o.erroDuplicado ?? { message: "Database error saving new user" } };
      }
      m.aCriar.add(email);
      await new Promise((r) => setTimeout(r, 2));
      m.criacoes++; m.utilizadores.set(email, "uid-1"); m.aCriar.delete(email);
      return { id: "uid-1", erro: null };
    },
    idExistente: (email) => Promise.resolve(o.semFuncaoSql ? undefined : m.utilizadores.get(email) ?? null),
    porLink: (email) => { m.links++; return Promise.resolve(m.utilizadores.get(email) ?? null); },
  };
  return { m, deps };
}

Deno.test("checkout.session.completed, customer.subscription.created e invoice.paid ao mesmo tempo → um só utilizador, nenhum evento falha", async () => {
  const { m, deps } = auth();
  const eventos = ["checkout.session.completed", "customer.subscription.created", "invoice.paid"];
  const ids = await Promise.all(eventos.map(() => garantirUtilizador(deps, "membro@example.com", null)));
  assertEquals(ids, ["uid-1", "uid-1", "uid-1"]);
  assertEquals(m.criacoes, 1);
  assertEquals(m.links, 0); // nunca gera link: invalidaria o das boas-vindas acabado de enviar
});

Deno.test("o Auth responde 'already registered' → o mesmo utilizador, sem erro", async () => {
  const { m, deps } = auth({ erroDuplicado: { message: "A user with this email address has already been registered", code: "email_exists" } });
  await garantirUtilizador(deps, "membro@example.com", null);
  assertEquals(await garantirUtilizador(deps, "membro@example.com", null), "uid-1");
  assertEquals(m.links, 0);
});

Deno.test("a criação falha e o utilizador não existe → erro verdadeiro (o Stripe repete o evento)", async () => {
  const { deps } = auth({ avariado: true });
  await assertRejects(() => garantirUtilizador(deps, "membro@example.com", null));
});

Deno.test("sem a função SQL: 'already registered' recorre ao link; outro erro continua a ser erro", async () => {
  const a = auth({ semFuncaoSql: true, erroDuplicado: { message: "User already registered" } });
  await garantirUtilizador(a.deps, "membro@example.com", null);
  assertEquals(await garantirUtilizador(a.deps, "membro@example.com", null), "uid-1");
  assertEquals(a.m.links, 1);
  const b = auth({ semFuncaoSql: true, avariado: true });
  await assertRejects(() => garantirUtilizador(b.deps, "membro@example.com", null));
});

Deno.test("quem já tem user_id não toca no Auth", async () => {
  const { m, deps } = auth();
  assertEquals(await garantirUtilizador(deps, "membro@example.com", "uid-9"), "uid-9");
  assertEquals(m.criacoes, 0);
});
