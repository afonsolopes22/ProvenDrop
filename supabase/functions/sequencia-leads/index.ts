// Follow-up e-mails for free-sample leads who did not subscribe: days 2, 4, 5 and 7 (2026-11-30; day 5 since 2026-12-14,
// migration 0047: apply it BEFORE deploying this version, the query below reads leads.seq_dia5_em).
//
// Called by pg_cron at 10:05 and 11:05 UTC (migration 0023); it only sends when it is 11:00 in Lisbon, after the
// 09:00 daily e-mail. Texts: textos.ts (approved copy in docs/emails-leads.md), English or PT-PT by leads.origem.
// Who gets what: escolha.ts. At most LIMITE_DIA e-mails a day (Resend free plan: 100 a day, shared with the daily
// e-mail and the samples); the oldest samples first, the rest wait for the next day.
// Each e-mail is claimed before it is sent (seq_diaN_em = now() where still empty), so a second run never sends it
// twice; if Resend fails it is released again. A Resend 429 (daily limit) stops the run and sends an alert.
// Every e-mail carries the unsubscribe link of the sample (same token) and List-Unsubscribe / List-Unsubscribe-Post.
// Logs never carry e-mails ("u:<hash>").
//
// Deploy:  supabase functions deploy sequencia-leads --project-ref maljrfgnnhtrjunnwlre --no-verify-jwt
// Secrets (already set): CRON_SECRET, RESEND_API_KEY, EMAIL_FROM, EMAIL_REPLY_TO, ALERT_EMAIL, APP_URL.
// Manual run (with x-cron-secret): ?forcar=1 ignores the hour; &so=<e-mail> limits the run to that one lead (tests).

import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { cronSecretOk } from "../_shared/auth.ts";
import { enviarEmail } from "../_shared/email.ts";
import { alertar } from "../_shared/alerta.ts";
import { idEmail, semSegredos } from "../_shared/log.ts";
import { enviadosHoje, horaLisboa, type Lead, proximo } from "./escolha.ts";
import { type Lingua, moldeSequencia } from "./textos.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const SITE = new URL(Deno.env.get("APP_URL") ?? "https://provendrop.com/app.html").origin;
const FUNCAO_CANCELAR = `${Deno.env.get("SUPABASE_URL")}/functions/v1/pedir-amostra`;
const HORA = 11;
const LIMITE_DIA = 50;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (!(await cronSecretOk(req))) return json({ erro: "não autorizado" }, 401);
  const q = new URL(req.url).searchParams;
  const forcar = q.get("forcar") === "1", so = (q.get("so") ?? "").trim().toLowerCase();
  const agora = new Date();
  if (!forcar && horaLisboa(agora) !== HORA) return json({ ok: true, saltado: "fora da hora", hora: horaLisboa(agora) });

  const campos = "id, email, origem, token_cancelar, amostra_enviada_em, unsubscribed_em, seq_dia2_em, seq_dia4_em, seq_dia5_em, seq_dia7_em";
  let pedido = admin.from("leads").select(campos).not("amostra_enviada_em", "is", null).order("amostra_enviada_em", { ascending: true }).limit(5000);
  if (so) pedido = pedido.eq("email", so);
  const [lr, mr] = await Promise.all([pedido, admin.from("subscritores").select("email")]);
  if (lr.error || mr.error) {
    console.error(`leitura: ${semSegredos((lr.error ?? mr.error)!.message)}`);
    return json({ erro: "erro interno" }, 500);
  }
  const leads = (lr.data ?? []) as (Lead & { id: number; origem: string | null; token_cancelar: string })[];
  const membros = new Set<string>((mr.data ?? []).map((m: { email: string }) => String(m.email).toLowerCase()));

  // the cap counts every follow-up sent today, not only this run's (the cron may call twice)
  let livres = LIMITE_DIA - (so ? 0 : enviadosHoje(leads, agora));
  const enviados = { 2: 0, 4: 0, 5: 0, 7: 0 } as Record<number, number>;
  let falhas = 0, esperam = 0, parado = "";

  for (const l of leads) {
    const dia = proximo(l, agora, membros);
    if (!dia) continue;
    if (livres <= 0) { esperam++; continue; }
    const coluna = `seq_dia${dia}_em`, quando = new Date().toISOString(), quem = await idEmail(l.email);
    const c = await admin.from("leads").update({ [coluna]: quando }).eq("id", l.id).is(coluna, null).select("id");
    if (c.error || !c.data?.length) continue;                        // already taken by another run
    const lingua: Lingua = l.origem === "pt" ? "pt" : "en";
    const cancelar = `${SITE}/unsubscribe.html?${lingua === "pt" ? "l=pt&" : ""}t=${l.token_cancelar}`;
    try {
      await enviarEmail({
        to: l.email, ...moldeSequencia(dia, lingua, SITE, cancelar),
        headers: { "List-Unsubscribe": `<${FUNCAO_CANCELAR}?cancelar=${l.token_cancelar}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      });
      enviados[dia]++; livres--;
      console.log(`dia ${dia} (${lingua}) enviado ${quem}`);
    } catch (e) {
      await admin.from("leads").update({ [coluna]: null }).eq("id", l.id).eq(coluna, quando);
      const m = semSegredos((e as Error).message);
      console.error(`dia ${dia} não enviado ${quem}: ${m}`);
      falhas++;
      if (/Resend 429/.test(m)) { parado = "limite do Resend"; break; }
    }
  }

  if (parado || falhas) {
    await alertar("Lead follow-up e-mails: problem", [
      parado ? "Resend refused with 429 (daily limit): the run stopped; the rest go tomorrow." : `${falhas} follow-up e-mail(s) could not be sent; they will be retried tomorrow.`,
      `Sent this run: day 2 = ${enviados[2]}, day 4 = ${enviados[4]}, day 5 = ${enviados[5]}, day 7 = ${enviados[7]}.`,
    ]);
  }
  return json({ ok: true, enviados, falhas, esperam_amanha: esperam, limite_dia: LIMITE_DIA, parado: parado || undefined });
});
