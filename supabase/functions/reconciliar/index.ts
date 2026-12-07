// M7 · Reconciliação diária Stripe ↔ base (só leitura).
//
// Chamada pelo pg_cron 1× por dia (06:30 UTC) com x-cron-secret, ou à mão:
//   POST …/reconciliar  com x-cron-secret.
// Compara as subscrições do Stripe (todas, excepto incomplete_expired) com
// public.subscricoes e os acessos derivados em public.subscritores. Não escreve
// nada ela própria: devolve o relatório em JSON e envia um alerta por e-mail quando há
// divergências. Com STRIPE_ACCEPT_TEST=1 lê o modo de teste (a chave decide).
// Reparação (2026-12-06, reparar.ts): uma subscrição viva que existe no Stripe e falta na base há mais de 15 min é
// registada sozinha, pedindo-o ao stripe-webhook (?sincronizar=<sub>, a mesma rotina dos eventos); sai um alerta a
// dizer o que foi registado. É a única escrita, e é o webhook que a faz.
//   POST …/reconciliar?so_reparar=1  (pg_cron de hora a hora, migração 0038): só esta reparação, sem o relatório diário.
// Também alerta quando há um evento REAL do Stripe por processar há mais de 1 hora (_shared/eventos_presos.ts).
//
// Deploy:  supabase functions deploy reconciliar --no-verify-jwt
// Segredos: STRIPE_SECRET_KEY, CRON_SECRET, RESEND_API_KEY, EMAIL_FROM, ALERT_EMAIL/EMAIL_REPLY_TO.

import Stripe from "npm:stripe@17.7.0";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { cronSecretOk } from "../_shared/auth.ts";
import { idEmail, semSegredos } from "../_shared/log.ts";
import { type Estado, estadoDaSubscricao, precisaDeFaturas } from "../_shared/estado.ts";
import { alertar } from "../_shared/alerta.ts";
import { eventosPresos, lerPorProcessar, linhaAlerta } from "../_shared/eventos_presos.ts";
import { deContaDeTeste, emailsDeTeste, semTeste } from "../_shared/teste.ts";
import { emFalta, linhaReparacao, reparar, type Reparacao } from "./reparar.ts";

type Membro = { email: string; origem: string; estado: string; user_id: string | null; bloqueado_em: string | null; em_atraso_desde: string | null; boas_vindas_em: string | null; is_test?: boolean | null };

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", {
  apiVersion: "2025-02-24.acacia", // a versão do SDK stripe@17.7.0 (só lê status e customer: igual nas duas formas)
  httpClient: Stripe.createFetchHttpClient(),
});
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!(await cronSecretOk(req))) return json({ erro: "não autorizado" }, 401);

  try {
    // 1. Stripe: todas as subscrições (paginação), excepto as expiradas sem pagamento.
    const noStripe = new Map<string, { estado: Estado; customer: string; status: string; criadaMs: number }>();
    for await (const sub of stripe.subscriptions.list({ status: "all", limit: 100, expand: ["data.customer"] })) {
      if (sub.status === "incomplete_expired") continue;
      // A mesma regra do stripe-webhook (_shared/estado.ts): depois de um teste, "active" sem fatura paga = incompleto.
      const agora = Math.floor(Date.now() / 1000), base = { status: sub.status, trialEnd: sub.trial_end ?? null, agora };
      const faturas = precisaDeFaturas(base)
        ? (await stripe.invoices.list({ subscription: sub.id, limit: 10 })).data.map((f: Stripe.Invoice) => ({ status: f.status ?? null, total: f.total ?? 0, created: f.created, billing_reason: f.billing_reason ?? null }))
        : [];
      noStripe.set(sub.id, { estado: estadoDaSubscricao({ ...base, faturas }), customer: typeof sub.customer === "string" ? sub.customer : sub.customer.id, status: sub.status, criadaMs: sub.created * 1000 });
    }

    // 2. Reparação: o que está vivo no Stripe e falta na base é registado pelo stripe-webhook (reparar.ts).
    const soReparar = new URL(req.url).searchParams.get("so_reparar") === "1";
    const ids = await admin.from("subscricoes").select("stripe_subscription_id");
    if (ids.error) throw ids.error;
    const porReparar = emFalta(
      [...noStripe].map(([id, s]) => ({ id, estado: s.estado, criadaMs: s.criadaMs })),
      new Set(((ids.data ?? []) as { stripe_subscription_id: string }[]).map((s) => s.stripe_subscription_id)), Date.now(),
    );
    const reparacoes: Reparacao[] = await reparar(porReparar, async (id) => {
      const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/stripe-webhook?sincronizar=${encodeURIComponent(id)}`, {
        method: "POST", headers: { "x-cron-secret": Deno.env.get("CRON_SECRET") ?? "", "Content-Type": "application/json" }, body: "{}",
      });
      return { status: r.status, corpo: await r.json().catch(() => ({})) as Record<string, unknown> };
    });
    const registadas = reparacoes.filter((r) => r.ok);
    if (registadas.length) {
      await alertar(`Reconciliação: ${registadas.length} subscrição(ões) em falta registada(s)`, [
        "Estas subscrições existiam no Stripe e não na base (o evento do Stripe não chegou ao webhook). Foram lidas do Stripe e registadas agora:",
        ...registadas.map(linhaReparacao),
        "Quem tem acesso recebe o e-mail de entrada pelo caminho habitual. Ver em Stripe → Programadores → Eventos porque o evento falhou.",
      ]);
    }
    if (reparacoes.length) console.log(`reparação: ${JSON.stringify(reparacoes)}`);
    if (soReparar) return json({ ok: true, so_reparar: true, stripe: noStripe.size, reparadas: registadas.length, falhadas: reparacoes.length - registadas.length, detalhe: reparacoes.map(linhaReparacao) });
    const falhou = new Map(reparacoes.filter((r) => !r.ok).map((r) => [r.id, r.detalhe]));

    // 3. Base (já com o que foi reparado): subscricoes e subscritores.
    const subs = await admin.from("subscricoes").select("stripe_subscription_id,email,origem,estado");
    if (subs.error) throw subs.error;
    const naBase = new Map((subs.data ?? []).map((s) => [s.stripe_subscription_id, s]));
    const membros = await admin.from("subscritores").select("email,origem,estado,user_id,bloqueado_em,em_atraso_desde,boas_vindas_em,is_test");
    if (membros.error) throw membros.error;
    // Contas de teste (0026): não contam como membros e as subscrições delas (de teste) não são divergências.
    const todos = (membros.data ?? []) as Membro[];
    const teste = emailsDeTeste(todos);
    const reais = semTeste(todos);

    const divergencias: string[] = [];
    // a) No Stripe e não na base (ou com estado diferente).
    for (const [id, s] of noStripe) {
      const b = naBase.get(id);
      if (!b) { divergencias.push(`• ${id}: existe no Stripe (${s.status}) e não em subscricoes${falhou.has(id) ? ` — reparação automática falhou (${falhou.get(id)})` : ""}`); continue; }
      if (b.estado !== s.estado) divergencias.push(`• ${id}: Stripe ${s.status} (${s.estado}) ≠ base ${b.estado}`);
    }
    // b) Na base e não no Stripe (apagada no Stripe, ou de outro modo/conta).
    for (const [id, b] of naBase) {
      if (!noStripe.has(id) && b.estado !== "cancelado" && !deContaDeTeste(b.email, teste)) divergencias.push(`• ${id}: na base como ${b.estado} mas não existe no Stripe deste modo`);
    }
    // c) Acesso sem subscrição direto viva.
    const comAcesso = reais.filter((m) => m.origem === "direto" && !m.bloqueado_em &&
      (m.estado === "ativo" || m.estado === "teste")); // em_atraso não tem acesso desde a 0029 (3 dias para regularizar)
    for (const m of comAcesso) {
      const viva = (subs.data ?? []).some((s) => s.email === m.email && s.origem === "direto" && (s.estado === "ativo" || s.estado === "teste" || s.estado === "em_atraso"));
      if (!viva) divergencias.push(`• ${await idEmail(m.email)}: tem acesso sem subscrição direto ativa/em atraso em subscricoes`);
      if (!m.boas_vindas_em && m.estado === "ativo") divergencias.push(`• ${await idEmail(m.email)}: ativo sem boas-vindas enviadas`);
    }

    // d) Eventos reais que o webhook recebeu e não acabou de processar há mais de 1 hora (as repetições do Stripe
    //    também falharam). Em modo de teste não se alerta; cada candidato é confirmado no Stripe como livemode.
    const modoTeste = (Deno.env.get("STRIPE_ACCEPT_TEST") ?? "") === "1";
    let presos: Awaited<ReturnType<typeof eventosPresos>> = [];
    if (!modoTeste) {
      const porProcessar = await lerPorProcessar((colunas) => admin.from("stripe_eventos").select(colunas).is("processado_em", null).order("recebido_em").limit(200));
      presos = await eventosPresos(porProcessar, Date.now(), async (id) => {
        try { return (await stripe.events.retrieve(id)).livemode === true; } catch { return null; }
      });
      if (presos.length) {
        await alertar(`Stripe: ${presos.length} evento(s) por processar há mais de 1 hora`, [
          "O webhook recebeu estes eventos reais e não os concluiu (as repetições do Stripe também falharam):",
          ...presos.map(linhaAlerta),
          "Corrigir a causa (ao lado do id, quando ficou guardada) e reenviar o evento no Stripe (Programadores → Eventos).",
        ]);
      }
    }

    const resumo = {
      ok: true, modo: modoTeste ? "teste" : "real",
      stripe: noStripe.size, base: naBase.size, membros_com_acesso: comAcesso.length, contas_teste: teste.size, divergencias: divergencias.length, eventos_presos: presos.length, reparadas: registadas.length,
      detalhe: divergencias,
    };
    if (divergencias.length) {
      await alertar(`Reconciliação: ${divergencias.length} divergência(s) Stripe ↔ base`, [
        `Modo ${resumo.modo}. Stripe: ${noStripe.size} subscrições; base: ${naBase.size}; membros com acesso: ${comAcesso.length}.`,
        ...divergencias,
        "Estas não foram alteradas. Ver docs/PAGAMENTOS.md (M7) para o procedimento.",
      ]);
    }
    console.log(`reconciliação: ${JSON.stringify({ ...resumo, detalhe: undefined })}`);
    return json(resumo);
  } catch (e) {
    console.error("reconciliar:", semSegredos((e as Error).message));
    return json({ erro: "erro interno" }, 500);
  }
});
