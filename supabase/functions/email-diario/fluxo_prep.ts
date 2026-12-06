// Preparação de fluxo.test.ts: tem de correr ANTES de index.ts ser carregado (index.ts lê o ambiente e chama
// Deno.serve ao carregar). Guarda o tratador de pedidos em vez de abrir um servidor.
for (const [k, v] of Object.entries({ SUPABASE_URL: "http://base.test", SUPABASE_SERVICE_ROLE_KEY: "x", CRON_SECRET: "s", HORA_ENVIO: "09:00",
  RESEND_API_KEY: "x", EMAIL_FROM: "ProvenDrop <t@example.test>", ALERT_EMAIL: "alerta@example.test" })) Deno.env.set(k, v);
Deno.env.delete("STRIPE_SECRET_KEY");
export const funcao: { tratar?: (r: Request) => Promise<Response> } = {};
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: (r: Request) => Promise<Response>) => { funcao.tratar = h; };
/** A rede simulada: o teste define `rede.fetch`. Posta aqui porque o supabase-js guarda o fetch global ao criar o cliente. */
export const rede: { fetch: typeof fetch } = { fetch: () => Promise.reject(new Error("rede por simular")) };
globalThis.fetch = ((...a: Parameters<typeof fetch>) => rede.fetch(...a)) as typeof fetch;
