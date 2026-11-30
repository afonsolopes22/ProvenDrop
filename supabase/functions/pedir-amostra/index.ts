// Free sample by e-mail, called by the home page forms (index.html and pt/index.html) without a session (2026-11-30).
//
// POST { email, formulario, origem, utm_source, utm_medium, utm_campaign, utm_content, utm_term }
//   origem: "pt" from the Portuguese landing page (/pt/), anything else counts as "en" (migration 0022).
//   1. guardar_lead() (migrations 0020, 0022): validates and saves the e-mail with the date, the page and the campaign tags;
//   2. if no sample was sent to this e-mail yet, claims it (amostra_enviada_em = now(), atomically) and sends the
//      sample e-mail through Resend (amostra.ts); if Resend fails, amostra_enviada_em goes back to null and an
//      alert goes to ALERT_EMAIL, so it can be sent by hand (the page then says "within 24 hours").
// Answer: { ok: true, enviado: "agora" | "antes" | "depois" } or { ok: false } (e-mail not saved).
// The page sends the Meta Lead event only when ok is true.
//
// Unsubscribe (migration 0021): the sample e-mail links to provendrop.com/unsubscribe.html?t=<token_cancelar> and
// carries List-Unsubscribe / List-Unsubscribe-Post (one click in Gmail) pointing here with ?cancelar=<token>.
//   POST ?cancelar=<token>  or  POST { cancelar: "<token>" }  → leads.unsubscribed_em = now() (kept if already set);
//   answer { ok: true } (also for an unknown token: nothing to reveal), { ok: false } for a malformed one.
// The page asks for a click first: link scanners in mail servers open links, they do not press buttons.
//
// Abuse guard (anyone can call it): one sample per e-mail, ever; at most ENVIOS_HORA samples per hour from the
// whole site (the rest are saved and wait for a manual send); guardar_lead caps new e-mails at 200 per hour.
// Logs never carry the e-mail (only "u:<hash>").
//
// Deploy:  supabase functions deploy pedir-amostra --project-ref maljrfgnnhtrjunnwlre --no-verify-jwt
// Secrets (already set for the other functions): RESEND_API_KEY, EMAIL_FROM, EMAIL_REPLY_TO (optional),
//   ALERT_EMAIL, APP_URL.

import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { enviarEmail } from "../_shared/email.ts";
import { alertar } from "../_shared/alerta.ts";
import { idEmail, semSegredos } from "../_shared/log.ts";
import { moldeAmostra, moldeAmostraPt } from "./amostra.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const APP_URL = Deno.env.get("APP_URL") ?? "https://provendrop.com/app.html";
const SITE = new URL(APP_URL).origin;
const PLANOS = `${SITE}/?utm_source=sample_email&utm_medium=email&utm_campaign=amostra#plans`;
const PLANOS_PT = `${SITE}/pt/?utm_source=sample_email&utm_medium=email&utm_campaign=amostra_pt#plans`;
const ENVIOS_HORA = 60;
const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;
const UTM = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
const FUNCAO = `${Deno.env.get("SUPABASE_URL")}/functions/v1/pedir-amostra`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** CORS: only the site (APP_URL origin) and localhost (tests), like corrigir-email. */
function cors(req: Request): Record<string, string> {
  const origem = req.headers.get("origin") ?? "";
  let ok = false;
  try {
    const o = new URL(origem);
    const local = o.hostname === "localhost" || o.hostname === "127.0.0.1" || o.hostname === "[::1]" || o.hostname.endsWith(".localhost");
    ok = o.origin === SITE || o.origin === SITE.replace("://", "://www.") || local;
  } catch { ok = false; }
  return ok
    ? { "Access-Control-Allow-Origin": origem, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Access-Control-Max-Age": "600", "Vary": "Origin" }
    : { "Vary": "Origin" };
}
const json = (req: Request, b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...cors(req) } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return json(req, { ok: false }, 405);

  // unsubscribe: from the page (JSON body) or from the mail client's one-click POST (token in the address)
  const tokenUrl = new URL(req.url).searchParams.get("cancelar");
  let b: Record<string, unknown> = {};
  if (!tokenUrl) { try { b = await req.json(); } catch { return json(req, { ok: false }, 400); } }
  if (tokenUrl !== null || "cancelar" in b) {
    const token = String(tokenUrl ?? b.cancelar ?? "").trim();
    if (!UUID.test(token)) return json(req, { ok: false }, 400);
    const u = await admin.from("leads").update({ unsubscribed_em: new Date().toISOString() }).eq("token_cancelar", token).is("unsubscribed_em", null).select("id");
    if (u.error) { console.error(`cancelar: ${semSegredos(u.error.message)}`); return json(req, { ok: false }, 500); }
    console.log(`cancelado: ${u.data?.length ? "sim" : "já estava ou token desconhecido"}`);
    return json(req, { ok: true });
  }

  const email = String(b.email ?? "").trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email)) return json(req, { ok: false }, 400);
  const quem = await idEmail(email);

  // 1. save (same function the database exposes; it normalises and validates again)
  const params: Record<string, unknown> = {
    p_email: email, p_formulario: typeof b.formulario === "string" ? b.formulario : null, p_origem: b.origem === "pt" ? "pt" : "en",
  };
  for (const k of UTM) params[`p_${k}`] = typeof b[k] === "string" ? String(b[k]).slice(0, 150) : null;
  const g = await admin.rpc("guardar_lead", params);
  if (g.error || g.data !== true) {
    if (g.error) console.error(`guardar_lead ${quem}: ${semSegredos(g.error.message)}`);
    return json(req, { ok: false }, g.error ? 500 : 400);
  }

  // 2. one sample per e-mail
  const atual = await admin.from("leads").select("amostra_enviada_em").eq("email", email).maybeSingle();
  if (atual.error) { console.error(`leads ${quem}: ${semSegredos(atual.error.message)}`); return json(req, { ok: true, enviado: "depois" }); }
  if (atual.data?.amostra_enviada_em) return json(req, { ok: true, enviado: "antes" });

  // site-wide cap: past it, the e-mail stays saved and waits for a manual send
  const hora = new Date(Date.now() - 3600_000).toISOString();
  const n = await admin.from("leads").select("id", { count: "exact", head: true }).gt("amostra_enviada_em", hora);
  if (n.error || (n.count ?? 0) >= ENVIOS_HORA) {
    console.error(`limite de amostras por hora atingido (${n.count ?? "?"}) ${quem}`);
    return json(req, { ok: true, enviado: "depois" });
  }

  // claim it (two quick clicks never send two e-mails)
  const agora = new Date().toISOString();
  const c = await admin.from("leads").update({ amostra_enviada_em: agora }).eq("email", email).is("amostra_enviada_em", null).select("id, token_cancelar");
  if (c.error) { console.error(`reservar ${quem}: ${semSegredos(c.error.message)}`); return json(req, { ok: true, enviado: "depois" }); }
  if (!c.data?.length) return json(req, { ok: true, enviado: "antes" });

  try {
    const token = String(c.data[0].token_cancelar);
    await enviarEmail({
      // the e-mail follows the page the request came from: /pt/ (origem "pt") gets it in PT-PT
      to: email, ...(b.origem === "pt" ? moldeAmostraPt(PLANOS_PT, `${SITE}/unsubscribe.html?l=pt&t=${token}`) : moldeAmostra(PLANOS, `${SITE}/unsubscribe.html?t=${token}`)),
      headers: { "List-Unsubscribe": `<${FUNCAO}?cancelar=${token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
    console.log(`amostra enviada ${quem}`);
    return json(req, { ok: true, enviado: "agora" });
  } catch (e) {
    await admin.from("leads").update({ amostra_enviada_em: null }).eq("email", email).eq("amostra_enviada_em", agora);
    console.error(`amostra não enviada ${quem}: ${semSegredos((e as Error).message)}`);
    await alertar("Free sample not sent", [
      "A visitor asked for the free sample on the home page and the e-mail could not be sent.",
      "Their address is saved in public.leads with amostra_enviada_em empty: send the sample by hand within 24 hours.",
      `Error: ${semSegredos((e as Error).message).slice(0, 200)}`,
    ]);
    return json(req, { ok: true, enviado: "depois" });
  }
});
