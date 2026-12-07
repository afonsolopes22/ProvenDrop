// Webhook do Stripe → subscricoes (uma linha por subscrição) e subscritores
// (acesso derivado), boas-vindas por magic link, alertas ao Afonso.
//
// Eventos tratados (o estado é SEMPRE relido com stripe.subscriptions.retrieve,
// nunca copiado da fotografia do evento — C1, M2, M3, B1):
//   checkout.session.completed                 → sincroniza a subscrição da sessão
//   customer.subscription.created/updated/deleted → sincroniza a subscrição
//   invoice.paid / invoice.payment_failed      → sincroniza a subscrição da fatura
//   customer.updated (cartão por omissão novo)  → durante um atraso: cobra logo a fatura em aberto (cobrar_ja.ts)
//   charge.dispute.created                     → marca o subscritor (bloqueado_em) e revoga o acesso + alerta (A4)
//   charge.refunded (total)                    → marca o subscritor e revoga o acesso + alerta; parcial → só alerta (A4, 2026-11-06)
//
// Modo (S1/M11): com STRIPE_ACCEPT_TEST=1 só entram eventos livemode=false; sem
// ele só entram livemode=true. Os outros recebem 200 vazio e um aviso no log.
//
// Idempotência (A1/A2): stripe_eventos nunca é apagada. Repetido já concluído →
// 200; repetido em curso há menos de 5 min → 503 (o Stripe volta a tentar);
// em curso há mais tempo (a função morreu) → reprocessa.
//
// Acesso: subscritores.origem/estado são derivados de subscricoes pela função
// SQL recalcular_subscritor (a melhor direto manda; um evento click nunca
// retira acesso a uma direto — C2/S3). tem_acesso() (0029) = não bloqueado,
// e (direto, ou click com estado_click = 'validado'), e ativo ou em teste.
//
// Pagamento em atraso (0029, _shared/atraso.ts): em_atraso NÃO tem acesso. Ao entrar em atraso a
// subscrição fica com prazo_pagamento = falha + 3 dias e o cliente recebe "Your ProvenDrop payment
// failed" (uma vez por atraso); ao pagar, os campos são limpos e recebe "You're all set". O varrimento
// ?atrasos=1 (pg_cron, de hora a hora) envia "1 day left" a 24 h do prazo e, passado o prazo, cancela a
// subscrição no Stripe: fica 'cancelado' com acesso_fim = prazo e, no plano Click, sai o alerta
// "Click subscription ended (payment)" (em vez de "Click subscription cancelled").
//
// Plano Click (0008/0009/0016): cada checkout Click grava codigo_compra, telefone,
// nome e loja. Desde 2026-11-13 (CLICK_AUTO_VALIDAR, por omissão ligado) a compra
// nova fica logo estado_click = 'validado' com validado_auto_em, recebe o e-mail de
// acesso e o Afonso recebe "Click purchase — access granted automatically" com um
// botão "Reject & refund" (admin.html?compra=<código>). Com CLICK_AUTO_VALIDAR=false
// fica 'pendente' como antes. A escrita só acontece onde estado_click is null: uma
// renovação ou um evento repetido nunca muda um 'recusado' nem um 'validado'. Um
// checkout NOVO de quem tinha sido recusado volta a 'pendente' (revisão manual,
// nunca automático). Regras em compra_click.ts. Quando uma subscrição Click passa a cancelado,
// alerta "Click subscription cancelled" para a Click tirar a pessoa do grupo.
//
// Boas-vindas (A3): só com acesso (direto ou Click validado), com reserva
// atómica (reservar_boas_vindas), magic link por token_hash (não é consumido
// por scanners de e-mail), marcadas só depois de o Resend aceitar. Varrimento
// ?varrer_boas_vindas=1 (pg_cron, 15 em 15 min) repete as que faltam, até 5
// tentativas, depois alerta. E-mail de regresso quando cancelado → ativo.
//
// Modos manuais (x-cron-secret, comparação em tempo constante — S5):
//   POST …?reenviar_boas_vindas=<email>   reenvia a quem tem acesso (B3)
//   POST …?varrer_boas_vindas=1           o mesmo que o pg_cron faz
//   POST …?sincronizar=<sub_…>            regista uma subscrição cujo evento se perdeu (reconciliar, 2026-12-06): refaz
//        o checkout.session.completed dessa subscrição, ou só a sincroniza se não houver sessão de checkout
//   POST …?atrasos=1                      avisos e cortes dos pagamentos em atraso (o mesmo que o pg_cron faz)
//   POST …?teste_email=boas_vindas|regresso|click|pagamento_falhou|ultimo_dia|regularizado   envia esse e-mail SÓ para ALERT_EMAIL, com o
//        botão a abrir a área (nenhum link de entrada é criado); não lê nem escreve em subscritores
//
// Deploy:  supabase functions deploy stripe-webhook --no-verify-jwt
// Segredos: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_ACCEPT_TEST,
//   STRIPE_PRICE_DIRETO, STRIPE_PRICE_CLICK, STRIPE_PAYMENT_LINK_DIRETO (opcional),
//   RESEND_API_KEY, EMAIL_FROM, EMAIL_REPLY_TO, ALERT_EMAIL, APP_URL, HORA_ENVIO,
//   MAGIC_LINK_MINUTOS, CRON_SECRET, CLICK_AUTO_VALIDAR (opcional; por omissão true), CLICK_TRIAL_ATE (opcional; por omissão 2026-11-20T23:59:00+00:00). SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY
//   são injetadas pelo Supabase.
//
// Logs e respostas sem e-mails nem erros internos (B5/S13): os e-mails aparecem
// como "u:<hash>" e as respostas 500 dizem só "erro interno".
//
// Versões da API (2026-11-06): o endpoint real entrega os eventos na API
// 2026-10-28.endive; as chamadas do SDK ficam fixadas em 2025-02-24.acacia. Os
// campos que mudaram entre as duas (subscrição da fatura, price_id das linhas,
// current_period_end, origem) são lidos nas duas formas por compat.ts.

import Stripe from "npm:stripe@17.7.0";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { enviarEmail, esc, molde, moldeBoasVindasClick, moldeFimTesteClick, moldeTesteUsadoClick } from "../_shared/email.ts";
import { cronSecretOk } from "../_shared/auth.ts";
import { idEmail, semSegredos } from "../_shared/log.ts";
import { mensagemDeErro } from "../_shared/erro_evento.ts";
import { alertar } from "../_shared/alerta.ts";
import { codigoDeCompra } from "../_shared/codigo.ts";
import { lojaDaSessao } from "../_shared/loja.ts";
import { autoValidarClick, type LinhaClick, registarCompraClick as decidirCompraClick } from "./compra_click.ts";
import { temAcesso as regraAcesso } from "../_shared/acesso.ts";
import { type Estado, estadoDaSubscricao, faturaPorCobrar, precisaDeFaturas } from "../_shared/estado.ts";
import { correrAtrasos, entrouEmAtraso, fecharCorte, moldeFalhou, moldeRegularizado, moldeUltimoDia, PRAZO_DIAS, saiuDeAtraso, type DepsAtraso, type LinhaAtraso } from "../_shared/atraso.ts";
import { garantirUtilizador as garantirUtilizadorCom } from "../_shared/utilizador.ts";
import { cobrarAposCartaoNovo, type LinhaCobrar, type ResumoCobrar } from "../_shared/cobrar_ja.ts";
import { avaliarCartaoAdicionado, avaliarTesteClick, fimDaOferta, fimDoTesteSemCartao, ofertaTerminou, type DepsTesteClick, type TipoDado } from "./teste_click.ts";
import {
  chargeDe, clienteDe, fimDoPeriodo, motivoBloqueio, origemDaSessao as origemCompat, origemDaSubscricao as origemSubCompat,
  prazoDaDisputa, precosDasLinhas, reembolsoTotal, subscricaoDaInvoice, valorTexto, type Origem,
} from "./compat.ts";

// Ensaio (stripe-webhook-teste/index.ts): a MESMA função publicada com outro nome e as chaves de TESTE do Stripe
// (segredos TESTE_STRIPE_…), para ensaiar de ponta a ponta sem tocar no webhook real. Só aceita eventos de teste e
// não tem modos manuais (x-cron-secret): esses correriam sobre as subscrições reais com a chave de teste.
const ENSAIO = (globalThis as { __PD_ENSAIO?: boolean }).__PD_ENSAIO === true;
const envStripe = (k: string) => Deno.env.get(ENSAIO ? `TESTE_${k}` : k);
// Diário do ensaio: o que cada evento fez (e-mails aceites pelo Resend, cobranças), gravado em public.config
// (chave "ensaio:…") para se poder ler sem acesso aos logs. Fora do ensaio não se escreve nada.
const DIARIO: string[] = [];
const anotar = (linha: string) => { if (ENSAIO) DIARIO.push(linha); };

// No ensaio, sem a chave ainda definida, a função arranca na mesma (e o Stripe recusa qualquer pedido).
const stripe = new Stripe(envStripe("STRIPE_SECRET_KEY") || (ENSAIO ? "sk_test_por_definir" : ""), {
  apiVersion: "2025-02-24.acacia", // a versão do SDK stripe@17.7.0 (forma "acacia"); os eventos chegam na 2026-10-28.endive (compat.ts)
  httpClient: Stripe.createFetchHttpClient(),
});
const cryptoProvider = Stripe.createSubtleCryptoProvider();
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const APP_URL = Deno.env.get("APP_URL") ?? "https://provendrop.com/app.html";
const LINK_DIRETO = envStripe("STRIPE_PAYMENT_LINK_DIRETO") ?? "";
const PRICE_DIRETO = envStripe("STRIPE_PRICE_DIRETO") ?? "";
const PRICE_CLICK = envStripe("STRIPE_PRICE_CLICK") ?? "";
const MINUTOS = Deno.env.get("MAGIC_LINK_MINUTOS") ?? "60";
/** Mensalidade Click nos e-mails (igual a PRICE_MONTHLY em config.js). */
const PRECO_CLICK = "15";
/** Área de membros com "Start my plan" (Checkout sem teste, conta-membro). */
const URL_COMECAR_PLANO = `${APP_URL}${APP_URL.includes("?") ? "&" : "?"}plano=click`;
const ACEITA_TESTE = ENSAIO || (Deno.env.get("STRIPE_ACCEPT_TEST") ?? "") === "1";
const EM_CURSO_MIN = 5;          // A2: janela em que um evento repetido recebe 503
const RESERVA_MIN = 10;          // A3: nova tentativa de boas-vindas só passados 10 min
const MAX_TENTATIVAS = 5;        // A3: depois disto, alerta
// Botão "Update payment" dos e-mails de pagamento em atraso (0029): o link fixo do portal do Stripe (o mesmo de
// config.js, STRIPE_PORTAL_LINK); sem ele, a área de membros, que mostra o ecrã de pagamento.
const URL_PAGAMENTO = (Deno.env.get("STRIPE_PORTAL_LINK") ?? "").trim() || APP_URL;
/** Click com acesso imediato (2026-11-13); por omissão ligado. "false" volta à validação manual (pendente). */
const CLICK_AUTO_VALIDAR = autoValidarClick(Deno.env.get("CLICK_AUTO_VALIDAR"));
// Fim da promoção do teste grátis (teste_click.ts): por omissão 2026-11-20T23:59:00+00:00.
const CLICK_TRIAL_ATE = fimDaOferta(Deno.env.get("CLICK_TRIAL_ATE"));

/** "9" ou "09:00" → "09:00"; vazio → "[HOUR]" (nunca se inventa uma hora). */
function horaTexto(): string {
  const h = (Deno.env.get("HORA_ENVIO") ?? "").trim();
  const m = h.match(/^(\d{1,2})(?::(\d{2}))?$/);
  return m ? `${m[1].padStart(2, "0")}:${m[2] ?? "00"}` : "[HOUR]";
}
const HORA = horaTexto();

type EstadoClick = "pendente" | "validado" | "recusado";

interface Subscritor {
  email: string; origem: Origem; estado: Estado; user_id: string | null;
  boas_vindas_em: string | null; boas_vindas_tentativas: number; regresso_em: string | null;
  bloqueado_em: string | null; em_atraso_desde: string | null; acesso_fim: string | null;
  estado_click: EstadoClick | null; loja: string | null;
}
const CAMPOS = "email,origem,estado,user_id,boas_vindas_em,boas_vindas_tentativas,regresso_em,bloqueado_em,em_atraso_desde,acesso_fim,estado_click,loja";

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const erroInterno = (status = 500) => json({ erro: "erro interno" }, status);

/** Espelho de public.tem_acesso() (0009): a regra está em _shared/acesso.ts (testada). */
const temAcesso = (s: Subscritor | null | undefined): boolean => regraAcesso(s);

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const url = new URL(req.url);

  // Modos manuais / pg_cron (protegidos por x-cron-secret, tempo constante).
  const reenviar = url.searchParams.get("reenviar_boas_vindas");
  const varrer = url.searchParams.get("varrer_boas_vindas");
  const testeEmail = url.searchParams.get("teste_email");
  const atrasos = url.searchParams.get("atrasos");
  const sincronizar = url.searchParams.get("sincronizar");
  if (reenviar !== null || varrer !== null || testeEmail !== null || atrasos !== null || sincronizar !== null) {
    if (ENSAIO) return json({ erro: "não existe no ensaio" }, 404);
    if (!(await cronSecretOk(req))) return json({ erro: "não autorizado" }, 401);
    try {
      if (testeEmail !== null) return await emailDeTeste(testeEmail.trim());
      if (atrasos !== null) return json(await varrerAtrasos());
      if (sincronizar !== null) {
        if (!/^sub_[A-Za-z0-9]{1,80}$/.test(sincronizar.trim())) return json({ erro: "subscrição inválida" }, 400);
        return json(await repararSubscricao(sincronizar.trim()));
      }
      if (varrer !== null) return json(await varrerBoasVindas());
      return await reenviarBoasVindas(reenviar!.trim().toLowerCase());
    } catch (e) {
      console.error("modo manual:", semSegredos((e as Error).message));
      return erroInterno();
    }
  }

  const assinatura = req.headers.get("stripe-signature") ?? "";
  const corpo = await req.text();

  // Verificação da assinatura: sem segredo configurado nada é aceite.
  const segredo = envStripe("STRIPE_WEBHOOK_SECRET") ?? "";
  if (!segredo) return erroInterno();
  let evento: Stripe.Event;
  try {
    evento = await stripe.webhooks.constructEventAsync(corpo, assinatura, segredo, undefined, cryptoProvider);
  } catch {
    return json({ erro: "assinatura inválida" }, 400);
  }

  // S1/M11: só o modo configurado. O outro recebe 200 vazio (o Stripe não repete) e um aviso.
  if (evento.livemode === ACEITA_TESTE) {
    console.warn(`evento ${evento.id} (${evento.type}) ignorado: livemode=${evento.livemode}, STRIPE_ACCEPT_TEST=${ACEITA_TESTE ? "1" : "0"}`);
    return json({ ok: true, ignorado: evento.livemode ? "evento live com função em modo de teste" : "evento de teste com função em modo real" });
  }

  // A1/A2: idempotência sem apagar nada.
  const ins = await admin.from("stripe_eventos").insert({ id: evento.id, tipo: evento.type });
  if (ins.error) {
    if (ins.error.code !== "23505") { console.error("stripe_eventos:", semSegredos(ins.error.message)); return erroInterno(); }
    const ex = await admin.from("stripe_eventos").select("processado_em,recebido_em,tentativas").eq("id", evento.id).maybeSingle();
    if (ex.error || !ex.data) return erroInterno();
    if (ex.data.processado_em) return json({ ok: true, repetido: true });
    const recente = Date.now() - new Date(ex.data.recebido_em).getTime() < EM_CURSO_MIN * 60e3;
    if (recente) return json({ erro: "evento em curso, tentar mais tarde" }, 503);
    await admin.from("stripe_eventos").update({ recebido_em: new Date().toISOString(), tentativas: (ex.data.tentativas ?? 1) + 1 }).eq("id", evento.id);
    console.warn(`evento ${evento.id} reprocessado (tentativa ${(ex.data.tentativas ?? 1) + 1})`);
  }

  try {
    let resultado: Record<string, unknown> = {};
    switch (evento.type) {
      case "checkout.session.completed":
        resultado = await aoCompletarCheckout(evento.data.object as Stripe.Checkout.Session);
        break;
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = evento.data.object as Stripe.Subscription;
        resultado = await sincronizarSubscricao(sub.id, null, evento.type === "customer.subscription.created");
        // A subscrição mudou de cartão (portal, link "payment update"): se está em atraso, cobra-se já.
        const antes = (evento.data as { previous_attributes?: Record<string, unknown> }).previous_attributes;
        const pmSub = typeof sub.default_payment_method === "string" ? sub.default_payment_method : sub.default_payment_method?.id ?? null;
        if (evento.type === "customer.subscription.updated" && antes && "default_payment_method" in antes && pmSub) {
          resultado = { ...resultado, cobranca: await aoMudarCartao(typeof sub.customer === "string" ? sub.customer : sub.customer.id, pmSub, sub.id) };
        }
        break;
      }
      case "customer.updated": {
        // Só quando o cartão por omissão do cliente mudou (o portal do Stripe escreve-o aqui).
        const c = evento.data.object as Stripe.Customer;
        const antes = (evento.data as { previous_attributes?: { invoice_settings?: Record<string, unknown> } }).previous_attributes;
        const pm = c.invoice_settings?.default_payment_method;
        const pmId = typeof pm === "string" ? pm : pm?.id ?? null;
        if (!antes?.invoice_settings || !("default_payment_method" in antes.invoice_settings) || !pmId) break;
        resultado = { cobranca: await aoMudarCartao(c.id, pmId) };
        break;
      }
      case "invoice.paid":
      case "invoice.payment_failed": {
        // invoice.subscription (acacia) ou invoice.parent.subscription_details.subscription (endive): compat.ts
        const subId = subscricaoDaInvoice(evento.data.object);
        if (!subId) { console.warn(`${evento.type} ${evento.id} sem subscrição: ignorado`); break; } // B2
        resultado = await sincronizarSubscricao(subId, null, false);
        break;
      }
      case "charge.dispute.created":
        resultado = await aoAbrirDisputa(evento.data.object as Stripe.Dispute);
        break;
      case "charge.refunded":
        resultado = await aoReembolsar(evento.data.object as Stripe.Charge);
        break;
      default:
        // outros eventos são ignorados de propósito
    }
    const fim = await admin.from("stripe_eventos").update({ processado_em: new Date().toISOString() }).eq("id", evento.id);
    if (fim.error) console.error("stripe_eventos.processado_em:", semSegredos(fim.error.message));
    if (ENSAIO) {
      await admin.from("config").upsert({ chave: `ensaio:${new Date().toISOString()}:${evento.type}:${evento.id}`, valor: JSON.stringify({ resultado, diario: DIARIO.splice(0) }) });
    }
    return json({ ok: true, ...resultado });
  } catch (e) {
    // Fica sem processado_em: o Stripe volta a tentar e, passados 5 min, reprocessa.
    // A causa fica em stripe_eventos.erro (sem segredos nem dados pessoais, máx. 300): o alerta diário mostra-a.
    const causa = mensagemDeErro(e);
    console.error(evento.type, evento.id, causa);
    try { await admin.from("stripe_eventos").update({ erro: causa }).eq("id", evento.id); } catch { /* sem a coluna (0030 por aplicar) ou sem base: a resposta é a mesma */ }
    return erroInterno();
  }
});

// ───────────────────────────────────────────────────────────────────────
// Origem

// Metadata da sessão/subscrição → price_id das linhas (nas duas formas da API,
// compat.ts) → payment link. M5: um erro da API ao listar as linhas é um erro
// (o Stripe repete), não "sem preços".
async function origemDaSessao(s: Stripe.Checkout.Session): Promise<Origem | null> {
  const semLinhas = origemCompat(s, [], PRICE_DIRETO, PRICE_CLICK);
  if (semLinhas) return semLinhas;
  const linhas = await stripe.checkout.sessions.listLineItems(s.id, { limit: 20 });
  const porPreco = origemCompat(s, precosDasLinhas(linhas.data).map((id) => ({ price: { id } })), PRICE_DIRETO, PRICE_CLICK);
  if (porPreco) return porPreco;
  if (LINK_DIRETO && s.payment_link === LINK_DIRETO) return "direto";
  return null;
}

function origemDaSubscricao(sub: Stripe.Subscription): Origem | null {
  return origemSubCompat(sub, PRICE_DIRETO, PRICE_CLICK);
}

// ───────────────────────────────────────────────────────────────────────
// Estado

/**
 * Estado da base (_shared/estado.ts). Depois de um teste grátis, "active" só conta com a fatura a seguir ao teste paga
 * (no Stripe a subscrição fica "active" antes de pagar: sem cartão por instantes, antes de ser cancelada; com cartão
 * durante a hora em que a fatura fica em rascunho). Com cartão, essa fatura é finalizada e cobrada já, em vez de esperar
 * pela hora do Stripe: o membro não perde o acesso nesse intervalo. Se a cobrança falhar, fica sem acesso.
 */
async function estadoComFaturas(sub: Stripe.Subscription, cliente: Stripe.Customer | null): Promise<Estado> {
  const agora = Math.floor(Date.now() / 1000);
  const base = { status: sub.status, trialEnd: sub.trial_end ?? null, agora };
  if (!precisaDeFaturas(base)) return estadoDaSubscricao({ ...base, faturas: [] });
  const ler = async () => (await stripe.invoices.list({ subscription: sub.id, limit: 10 })).data
    .map((f: Stripe.Invoice) => ({ id: f.id ?? "", status: f.status ?? null, total: f.total ?? 0, created: f.created, billing_reason: f.billing_reason ?? null }));
  let faturas = await ler();
  const estado = estadoDaSubscricao({ ...base, faturas });
  const porCobrar = estado === "incompleto" ? faturaPorCobrar({ trialEnd: sub.trial_end ?? null, faturas }) : null;
  const temCartao = !!sub.default_payment_method || !!cliente?.invoice_settings?.default_payment_method;
  if (!porCobrar || !temCartao) return estado;
  try {
    await stripe.invoices.finalizeInvoice(porCobrar, { auto_advance: true });
    await stripe.invoices.pay(porCobrar);
    console.log(`fatura depois do teste cobrada já (${sub.id})`);
  } catch (e) {
    // Cartão recusado ou fatura já em processamento: fica sem acesso; o invoice.paid / payment_failed volta a sincronizar.
    console.warn(`fatura depois do teste ${sub.id}: ${semSegredos((e as Error).message)}`);
  }
  faturas = await ler();
  return estadoDaSubscricao({ ...base, faturas });
}

/**
 * Relê a subscrição no Stripe e escreve o estado ATUAL em subscricoes; depois
 * recalcula subscritores (acesso derivado), cria o login quando há acesso,
 * tenta as boas-vindas e deteta o regresso. `origemHint` vem da sessão de
 * checkout (metadata / payment link); `nova` liga o alerta de duplicados (C2).
 */
async function sincronizarSubscricao(subId: string, origemHint: Origem | null, nova: boolean): Promise<Record<string, unknown>> {
  const sub = await stripe.subscriptions.retrieve(subId, { expand: ["customer"] });
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const cliente = typeof sub.customer === "string" ? null : sub.customer;
  const emailStripe = cliente && !cliente.deleted ? (cliente.email ?? "").trim().toLowerCase() : "";

  const existente = await admin.from("subscricoes").select("email,origem,estado,em_atraso_desde,cancel_at," + CAMPOS_ATRASO).eq("stripe_subscription_id", sub.id).maybeSingle() as
    { data: (Partial<LinhaAtraso> & { cancel_at?: string | null }) | null; error: unknown };
  if (existente.error) throw existente.error;

  const email = emailStripe || existente.data?.email || "";
  if (!email) { console.warn(`subscrição ${sub.id} sem e-mail: ignorada`); return { ignorado: "sem e-mail" }; }
  const uid = await idEmail(email);

  let origem: Origem | null = origemHint ?? origemDaSubscricao(sub) ?? (existente.data?.origem as Origem | undefined) ?? null;
  if (!origem) { console.warn(`origem desconhecida na subscrição ${sub.id} (${uid}): registada como "click", sem acesso`); origem = "click"; }

  const estado = await estadoComFaturas(sub, cliente && !cliente.deleted ? cliente as Stripe.Customer : null);
  const emAtrasoDesde = estado === "em_atraso" ? (existente.data?.em_atraso_desde ?? new Date().toISOString()) : null;
  // current_period_end no topo (acacia) ou em items.data[0] (endive): compat.ts
  const fim = fimDoPeriodo(sub);
  let cancelAt = sub.cancel_at ? new Date(sub.cancel_at * 1000).toISOString()
    : sub.cancel_at_period_end && fim ? new Date(fim * 1000).toISOString() : null;
  // Pagamento em atraso (0029, _shared/atraso.ts). Uma subscrição que acaba 'cancelado' com um atraso em curso acabou
  // por falta de pagamento: cancel_at (→ acesso_fim) é o fim do prazo, que um evento repetido não pode apagar.
  const jaEmAtraso = existente.data?.estado === "em_atraso";
  const fimPorPagamento = estado === "cancelado" && !!existente.data?.prazo_pagamento && (jaEmAtraso || !!existente.data?.corte_em);
  if (fimPorPagamento && existente.data?.corte_em) cancelAt = existente.data.cancel_at ?? cancelAt;

  const testeFim = sub.status === "trialing" && sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null;
  const up = await admin.from("subscricoes").upsert({
    stripe_subscription_id: sub.id, stripe_customer_id: customer, email, origem, estado,
    cancel_at: cancelAt, em_atraso_desde: emAtrasoDesde, teste_fim: testeFim,
    // 2026-12-01 (0025): fim do período pago atual = dia do próximo pagamento ("Next payment on" na Subscription)
    periodo_fim: fim ? new Date(fim * 1000).toISOString() : null,
  }, { onConflict: "stripe_subscription_id" });
  if (up.error) throw up.error;

  // Garante a linha do subscritor (sem tocar em nada se já existir) e deriva origem/estado.
  const antes = await admin.from("subscritores").select(CAMPOS).eq("email", email).maybeSingle();
  if (antes.error) throw antes.error;
  if (!antes.data) {
    const novo = await admin.from("subscritores").insert({ email, origem, estado });
    if (novo.error && novo.error.code !== "23505") throw novo.error;
  }

  // Atraso: prazo e e-mails, ANTES de derivar o subscritor (recalcular copia prazo_pagamento) e antes de sair por
  // falta de acesso (quem está em_atraso já não tem acesso).
  const linhaAtraso: LinhaAtraso = {
    stripe_subscription_id: sub.id, email, origem, estado, em_atraso_desde: emAtrasoDesde,
    prazo_pagamento: existente.data?.prazo_pagamento ?? null, aviso_atraso_em: existente.data?.aviso_atraso_em ?? null,
    aviso_ultimo_dia_em: existente.data?.aviso_ultimo_dia_em ?? null, corte_em: existente.data?.corte_em ?? null,
  };
  let atraso: Record<string, unknown> | null = null;
  if (estado === "em_atraso") {
    // Prazo = falha + 3 dias. Quem já estava em atraso sem prazo (antes da 0029) conta a partir de agora.
    atraso = await entrouEmAtraso(depsAtraso(), linhaAtraso, jaEmAtraso ? new Date().toISOString() : emAtrasoDesde!);
  } else if (fimPorPagamento && jaEmAtraso) {
    atraso = { corte: await fecharCorte(depsAtraso(), linhaAtraso) };
  } else if ((estado === "ativo" || estado === "teste") && existente.data?.prazo_pagamento) {
    atraso = { regularizado: await saiuDeAtraso(depsAtraso(), linhaAtraso) }; // pagou: campos limpos, "You're all set"
  }
  const rec = await admin.rpc("recalcular_subscritor", { p_email: email });
  if (rec.error) throw rec.error;
  const depois = rec.data as Subscritor | null;
  if (!depois) throw new Error("recalcular_subscritor sem linha");

  const resultado: Record<string, unknown> = { subscricao: sub.id, estado, origem, acesso: temAcesso(depois), ...(atraso ? { atraso } : {}) };

  // C2: o mesmo e-mail com duas subscrições a cobrar.
  if (nova || estado === "ativo") {
    const ativas = await admin.from("subscricoes").select("stripe_subscription_id,origem,estado").eq("email", email).in("estado", ["ativo", "teste", "em_atraso"]);
    if (!ativas.error && (ativas.data?.length ?? 0) > 1) {
      resultado.duplicadas = ativas.data!.length;
      await alertar("Mesmo e-mail com duas subscrições a cobrar", [
        `Subscritor ${uid} tem ${ativas.data!.length} subscrições ativas/em atraso:`,
        ...ativas.data!.map((s) => `• ${s.stripe_subscription_id} (${s.origem}, ${s.estado})`),
        "Ver no Stripe (Clientes → pesquisar pelo e-mail) e cancelar/reembolsar a que não deve existir.",
      ]);
    }
  }

  // Subscrição Click que passa a cancelado (customer.subscription.deleted ou qualquer sincronização
  // que a encontre cancelada): o Afonso avisa a Click para tirar a pessoa do grupo. Direto: nada.
  // Fim por falta de pagamento: o alerta é outro ("Click subscription ended (payment)", fecharCorte), uma só vez.
  if (origem === "click" && estado === "cancelado" && existente.data?.estado !== "cancelado" && !fimPorPagamento) {
    resultado.alerta_cancelamento_click = await alertarCancelamentoClick(email);
    // Fim de um teste sem cartão (o Stripe cancela: missing_payment_method = cancel): e-mail ao cliente para começar o plano.
    const fimTeste = fimDoTesteSemCartao({
      anterior: existente.data?.estado ?? null, trialEnd: sub.trial_end ?? null, endedAt: sub.ended_at ?? null,
      cancelAtPeriodEnd: !!sub.cancel_at_period_end, cancelAt: sub.cancel_at ?? null,
    });
    console.log(`cancelada ${sub.id}: motivo Stripe ${sub.cancellation_details?.reason ?? "—"}, fim do teste sem cartão: ${fimTeste}`);
    if (fimTeste) resultado.fim_teste_email = await emailCliente(email, moldeFimTesteClick(URL_COMECAR_PLANO, PRECO_CLICK));
  }

  // Sem acesso (Click pendente/recusado, incompleto, cancelado, bloqueado): nem login nem e-mail.
  // M3: incomplete não cria utilizador nem recebe e-mail. Um Click validado que (re)ativa passa daqui.
  if (!temAcesso(depois)) return resultado;

  if (!depois.user_id) {
    const uidAuth = await garantirUtilizador(email, null);
    if (uidAuth) { await admin.from("subscritores").update({ user_id: uidAuth }).eq("email", email); depois.user_id = uidAuth; }
  }
  if (!depois.boas_vindas_em) {
    resultado.boas_vindas = await tentarBoasVindas(email, "boas_vindas") ? "enviadas" : "por_enviar";
  } else if (antes.data && antes.data.estado === "cancelado" && depois.estado === "ativo") {
    // Regresso: já tinha sido membro, voltou a pagar.
    resultado.regresso = await tentarBoasVindas(email, "regresso") ? "enviado" : "por_enviar";
  }
  return resultado;
}

/**
 * Alerta "Click subscription cancelled · <codigo>" ao ALERT_EMAIL (nunca à Click): com o que a
 * Click precisa para encontrar a pessoa no grupo. Devolve true se o e-mail foi aceite.
 */
async function alertarCancelamentoClick(email: string): Promise<boolean> {
  const q = await admin.from("subscritores").select("nome,telefone,loja,codigo_compra").eq("email", email).maybeSingle();
  if (q.error) throw q.error;
  const s = (q.data ?? {}) as { nome?: string | null; telefone?: string | null; loja?: string | null; codigo_compra?: string | null };
  return await alertar(`Click subscription cancelled · ${s.codigo_compra ?? "—"}`, [
    `Name: ${s.nome ?? "—"}`, `Phone: ${s.telefone ?? "—"}`, `Store: ${s.loja ?? "—"}`, `E-mail: ${email}`,
    "Tell Click to remove them from the WhatsApp group.",
  ]);
}

// ───────────────────────────────────────────────────────────────────────
// Pagamento em atraso (0029): ligações de _shared/atraso.ts à base, ao Stripe e ao Resend

const CAMPOS_ATRASO = "prazo_pagamento,aviso_atraso_em,aviso_ultimo_dia_em,corte_em";

function depsAtraso(): DepsAtraso {
  const ok = <T>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };
  const deSub = (_id: string) => admin.from("subscricoes");
  return {
    agora: () => Date.now(),
    fixarPrazo: async (id, prazo) => {
      ok(await deSub(id).update({ prazo_pagamento: prazo }).eq("stripe_subscription_id", id).is("prazo_pagamento", null));
      const l = ok(await deSub(id).select("prazo_pagamento").eq("stripe_subscription_id", id).maybeSingle()) as { prazo_pagamento: string | null } | null;
      return l?.prazo_pagamento ?? prazo;
    },
    // A condição vai na própria escrita (is null): dois eventos ao mesmo tempo só deixam um reclamar.
    reclamar: async (id, campo) => ((ok(await deSub(id).update({ [campo]: new Date().toISOString() }).eq("stripe_subscription_id", id).is(campo, null).select("stripe_subscription_id")) as unknown[]) ?? []).length > 0,
    libertar: async (id, campo) => { ok(await deSub(id).update({ [campo]: null }).eq("stripe_subscription_id", id)); },
    limpar: async (id) => {
      const a = ok(await deSub(id).select("aviso_atraso_em").eq("stripe_subscription_id", id).maybeSingle()) as { aviso_atraso_em: string | null } | null;
      const u = ok(await deSub(id).update({ prazo_pagamento: null, aviso_atraso_em: null, aviso_ultimo_dia_em: null, corte_em: null })
        .eq("stripe_subscription_id", id).not("prazo_pagamento", "is", null).select("stripe_subscription_id")) as unknown[] | null;
      return { limpou: (u?.length ?? 0) > 0, avisado: !!a?.aviso_atraso_em };
    },
    membro: async (email) => {
      const s = ok(await admin.from("subscritores").select("is_test,bloqueado_em,origem,estado_click").eq("email", email).maybeSingle()) as
        { is_test: boolean | null; bloqueado_em: string | null; origem: string | null; estado_click: string | null } | null;
      return s ? { is_test: s.is_test === true, bloqueado: !!s.bloqueado_em, com_porta: s.origem === "direto" || (s.origem === "click" && s.estado_click === "validado") } : null;
    },
    enviar: async (para, m) => { await enviarEmail({ to: para, ...m }); anotar(`email enviado: ${m.subject}`); },
    estadoStripe: async (id) => (await stripe.subscriptions.retrieve(id)).status,
    cancelarStripe: async (id) => {
      await stripe.subscriptions.cancel(id, { prorate: false, invoice_now: false });
      // O cancelamento deixa a fatura em aberto e pagável à mão (só desliga a cobrança automática): anula-se, para
      // ninguém pagar uma subscrição que já acabou. Falhar aqui não desfaz o corte (fica no log).
      try {
        const abertas = await stripe.invoices.list({ subscription: id, status: "open", limit: 20 });
        for (const f of abertas.data) if (f.id) await stripe.invoices.voidInvoice(f.id);
      } catch (e) { console.error(`corte ${id}: faturas em aberto por anular: ${semSegredos((e as Error).message)}`); }
    },
    marcarCortada: async (id, fim) => {
      const l = ok(await deSub(id).update({ estado: "cancelado", cancel_at: fim, em_atraso_desde: null }).eq("stripe_subscription_id", id).select("email")) as Array<{ email: string }> | null;
      for (const x of l ?? []) { const rec = await admin.rpc("recalcular_subscritor", { p_email: x.email }); if (rec.error) throw rec.error; }
    },
    sincronizar: async (id) => { await sincronizarSubscricao(id, null, false); },
    dadosClick: async (email) => (ok(await admin.from("subscritores").select("nome,telefone,loja,codigo_compra").eq("email", email).maybeSingle()) ?? { nome: null, telefone: null, loja: null, codigo_compra: null }) as
      { nome: string | null; telefone: string | null; loja: string | null; codigo_compra: string | null },
    alertar,
    urlPagamento: URL_PAGAMENTO,
    appUrl: APP_URL,
  };
}

/**
 * Cartão novo num cliente (cobrar_ja.ts): se tem uma subscrição em_atraso dentro do prazo, paga-se já a fatura em
 * aberto com esse cartão e relê-se a subscrição (acesso de volta, "You're all set"). Sem atraso, não faz nada.
 * `soSub`: quando foi UMA subscrição a mudar de cartão, só essa é cobrada.
 */
async function aoMudarCartao(customer: string, pm: string, soSub: string | null = null): Promise<ResumoCobrar | null> {
  const q = await admin.from("subscricoes").select("stripe_subscription_id,email,estado,prazo_pagamento,corte_em").eq("stripe_customer_id", customer).eq("estado", "em_atraso").limit(20);
  if (q.error) throw q.error;
  const linhas = ((q.data ?? []) as unknown as LinhaCobrar[]).filter((l) => !soSub || l.stripe_subscription_id === soSub);
  if (!linhas.length) return null;
  const r = await cobrarAposCartaoNovo({
    agora: () => Date.now(),
    membro: async (email) => {
      const s = await admin.from("subscritores").select("is_test").eq("email", email).maybeSingle();
      if (s.error) throw s.error;
      return s.data ? { is_test: s.data.is_test === true } : null;
    },
    faturasAbertas: async (id) => (await stripe.invoices.list({ subscription: id, status: "open", limit: 20 })).data.map((f: { id?: string | null }) => f.id).filter((x: string | null | undefined): x is string => !!x),
    // A chave de idempotência junta fatura e cartão: dois eventos do mesmo cartão novo só cobram uma vez.
    pagar: async (fatura, cartao) => {
      try { await stripe.invoices.pay(fatura, { payment_method: cartao }, { idempotencyKey: `cobrar-ja:${fatura}:${cartao}` }); anotar(`invoices.pay ok: ${fatura} com ${cartao}`); }
      catch (e) { anotar(`invoices.pay recusado: ${fatura} com ${cartao}`); console.warn(`cobrança imediata da fatura ${fatura} não entrou: ${semSegredos((e as Error).message)}`); throw e; }
    },
    fixarMetodo: async (id, cartao) => { await stripe.subscriptions.update(id, { default_payment_method: cartao }); },
    sincronizar: async (id) => { await sincronizarSubscricao(id, null, false); },
  }, linhas, pm);
  console.log(`cartão novo: ${JSON.stringify(r)}`);
  return r;
}

/** pg_cron (de hora a hora, 0029): e-mail da falha a quem falta, "1 day left" a 24 h do prazo, e o corte de quem o passou. */
async function varrerAtrasos(): Promise<Record<string, unknown>> {
  const q = await admin.from("subscricoes").select("stripe_subscription_id,email,origem,estado,em_atraso_desde," + CAMPOS_ATRASO).eq("estado", "em_atraso").limit(200);
  if (q.error) throw q.error;
  const r = await correrAtrasos(depsAtraso(), (q.data ?? []) as unknown as LinhaAtraso[]);
  console.log(`atrasos: ${JSON.stringify(r)}`);
  return { ok: true, ...r };
}

/**
 * Reparação pedida pela reconciliação (reconciliar/reparar.ts): a subscrição existe no Stripe e falta na base porque o
 * evento se perdeu. Com sessão de checkout concluída refaz-se o checkout.session.completed (origem da sessão, dados do
 * plano Click, desbloqueio de reembolso); sem ela, sincroniza-se só a subscrição. Uma subscrição ainda em teste grátis
 * (trialing) é só sincronizada: o caminho do checkout corria as regras do teste (avaliarTesteDaCompra), que podem
 * acabar o teste e cobrar ou cancelar, e uma reparação horas depois nunca mexe em dinheiro. Nesse caso um Click fica
 * sem estado_click (sem acesso) e o alerta da reconciliação diz ao Afonso para ver. Chamar duas vezes para a mesma
 * subscrição não duplica linhas nem e-mails (upsert por subscrição, boas-vindas com reserva).
 */
async function repararSubscricao(subId: string): Promise<Record<string, unknown>> {
  const emTeste = (await stripe.subscriptions.retrieve(subId)).status === "trialing";
  const sessoes = emTeste ? { data: [] as Stripe.Checkout.Session[] } : await stripe.checkout.sessions.list({ subscription: subId, limit: 1 });
  const s = sessoes.data[0];
  const resultado = s && s.status === "complete" ? { via: "checkout", ...(await aoCompletarCheckout(s)) } : { via: "subscricao", ...(await sincronizarSubscricao(subId, null, true)) };
  console.log(`reparação ${subId}: ${JSON.stringify({ via: resultado.via, estado: (resultado as Record<string, unknown>).estado, acesso: (resultado as Record<string, unknown>).acesso })}`);
  return (resultado as Record<string, unknown>).ignorado ? resultado : { ok: true, ...resultado };
}

async function aoCompletarCheckout(s: Stripe.Checkout.Session): Promise<Record<string, unknown>> {
  // Cartão adicionado a meio de um teste sem cartão (conta-membro, acao adicionar_cartao): Checkout em modo setup.
  if (s.mode === "setup") return await aoAdicionarCartao(s);
  if (s.payment_status !== "paid" && s.payment_status !== "no_payment_required") return { ignorado: `payment_status=${s.payment_status}` };
  const subId = typeof s.subscription === "string" ? s.subscription : s.subscription?.id ?? null;
  if (!subId) { console.warn(`sessão ${s.id} sem subscrição: ignorada`); return { ignorado: "sem subscrição" }; }
  // Compra nova paga de quem só estava bloqueado por um reembolso total (ex.: Click recusado e
  // reembolsado que agora compra o plano Platform): o bloqueio sai antes de derivar o acesso.
  const desbloqueado = await desbloquearReembolso((s.customer_details?.email ?? s.customer_email ?? "").trim().toLowerCase());
  // A origem da sessão (metadata do Payment Link) é o sinal mais fiável.
  const resultado = await sincronizarSubscricao(subId, await origemDaSessao(s), true);
  if (desbloqueado) resultado.desbloqueado = true;
  if (resultado.origem === "click" && s.metadata?.pd_acao === "assinar_click") {
    // Plano começado na área de membros depois do teste (conta-membro, acao assinar_click): sem teste, com cartão.
    // A pessoa já é cliente Click validado: não há novo código de compra nem nova validação.
    const email = (s.customer_details?.email ?? s.customer_email ?? "").trim().toLowerCase();
    const q = await admin.from("subscritores").select("nome,telefone,loja,codigo_compra").eq("email", email).maybeSingle();
    const d = (q.data ?? {}) as { nome?: string | null; telefone?: string | null; loja?: string | null; codigo_compra?: string | null };
    resultado.click = { plano_depois_do_teste: true, email_enviado: await alertar(`Click plan started after the free trial · ${d.codigo_compra ?? "—"}`, [
      `Name: ${d.nome ?? "—"}`, `Phone: ${d.telefone ?? "—"}`, `Store: ${d.loja ?? "—"}`, `E-mail: ${email}`,
      "The first month was paid. Tell Click to add them back to the WhatsApp group.",
    ]) };
    return resultado;
  }
  if (resultado.origem === "click") {
    // Teste grátis (0017): um teste por pessoa, nenhum com cartão pré-pago. Corre antes da validação, para o
    // alerta e o e-mail de acesso já saberem se houve teste e se a cobrança falhou.
    const teste = await avaliarTesteDaCompra(s, subId);
    if (teste.cobrado !== null) Object.assign(resultado, await sincronizarSubscricao(subId, "click", false)); // teste acabado ou subscrição cancelada
    resultado.teste = teste;
    resultado.click = await registarCompraClick(s, notaTeste(teste));
  }
  return resultado;
}

/**
 * Plano Click: grava código "PD-XXXXXX" (o mesmo de bem-vindo-click.html), telefone, nome e loja do checkout e
 * decide o estado_click (compra_click.ts). Com acesso imediato, envia já o e-mail de entrada e alerta o Afonso com
 * "Reject & refund". Se o alerta falhar (Resend), a linha fica na mesma: consulta-se com
 *   select email, nome, telefone, loja, codigo_compra, estado_click, validado_auto_em from subscritores where origem = 'click'.
 */
async function registarCompraClick(s: Stripe.Checkout.Session, nota: string[] = []): Promise<Record<string, unknown>> {
  const email = (s.customer_details?.email ?? s.customer_email ?? "").trim().toLowerCase();
  if (!email) return { click: "sem e-mail na sessão" };
  const verificar = <T>(r: { data: T; error: unknown }) => { if (r.error) throw r.error; return r.data; };
  return await decidirCompraClick({
    autoValidar: CLICK_AUTO_VALIDAR,
    agora: () => new Date().toISOString(),
    ler: async (e) => verificar(await admin.from("subscritores")
      .select("estado_click,codigo_compra,user_id,boas_vindas_em,validado_auto_em,origem,estado,bloqueado_em,em_atraso_desde")
      .eq("email", e).maybeSingle()) as LinhaClick | null,
    gravarDados: async (e, d) => { verificar(await admin.from("subscritores").update(d).eq("email", e)); },
    // Condição na própria escrita (is null): nunca muda quem já está validado ou recusado.
    marcarSeSemEstado: async (e, campos) => ((verificar(await admin.from("subscritores").update(campos).eq("email", e).is("estado_click", null).select("email")) as unknown[]) ?? []).length > 0,
    reabrirRecusado: async (e) => ((verificar(await admin.from("subscritores").update({ estado_click: "pendente" }).eq("email", e).eq("estado_click", "recusado").select("email")) as unknown[]) ?? []).length > 0,
    garantirLogin: async (e) => {
      const u = await garantirUtilizador(e, null);
      if (u) await admin.from("subscritores").update({ user_id: u }).eq("email", e).is("user_id", null);
    },
    enviarAcesso: (e, tipo) => tentarBoasVindas(e, tipo),
    alertar,
    linkAdmin: (codigo) => new URL(`admin.html?compra=${encodeURIComponent(codigo)}`, APP_URL).href,
  }, { email, codigo: await codigoDeCompra(s.id), telefone: (s.customer_details?.phone ?? "").trim() || null, nome: (s.customer_details?.name ?? "").trim() || null, loja: lojaDaSessao(s), sessao: s.id, nota });
}

type ResultadoTeste = { teste: boolean; motivo: string | null; cobrado: boolean | null; semCartao: boolean; ultimos4: string | null };

/** Linhas do alerta sobre o teste grátis. */
function notaTeste(t: ResultadoTeste): string[] {
  if (t.teste) return [t.semCartao ? "Free trial: yes (5 days), no card yet." : `Free trial: yes (5 days). Card ending ${t.ultimos4 ?? "—"}.`];
  if (t.cobrado === null) return [];
  if (t.semCartao) return [`Free trial: NO (${t.motivo}). No card: subscription cancelled, nothing charged, no access; the customer was e-mailed.`];
  return [`Free trial: NO (${t.motivo}). ${t.cobrado ? "The first month was charged right away." : "The charge failed: subscription cancelled, no access."} Card ending ${t.ultimos4 ?? "—"}.`];
}

/** Cartão da subscrição: método de pagamento da subscrição, ou o do cliente (Checkout com teste guarda-o num destes). */
async function cartaoDaSubscricao(sub: Stripe.Subscription): Promise<{ fingerprint: string | null; funding: string | null; last4: string | null } | null> {
  const ler = (pm: Stripe.PaymentMethod | null) => pm?.card ? { fingerprint: pm.card.fingerprint ?? null, funding: pm.card.funding ?? null, last4: pm.card.last4 ?? null } : null;
  const dpm = sub.default_payment_method;
  if (dpm) return ler(typeof dpm === "string" ? await stripe.paymentMethods.retrieve(dpm) : dpm);
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const lista = await stripe.paymentMethods.list({ customer, type: "card", limit: 1 });
  return ler(lista.data[0] ?? null);
}

/**
 * Anti-abuso do teste grátis (teste_click.ts): guarda cartão, telefone e loja normalizados; se algum já teve teste
 * noutra subscrição, ou se o cartão é pré-pago, acaba o teste e cobra logo (payment_behavior error_if_incomplete:
 * se a cobrança falha, a subscrição é cancelada). O mesmo se a subscrição foi criada depois do fim da oferta
 * (CLICK_TRIAL_ATE): quem já está em teste não é tocado, porque isto só corre na compra (checkout.session.completed).
 */
/** Ligações de teste_click.ts à base, ao Stripe e ao e-mail. */
function depsTeste(): DepsTesteClick {
  return {
    reclamar: async (valores, e, subscricao) => {
      const ins = await admin.from("testes_click_usados")
        .upsert(valores.map((v) => ({ ...v, email: e, stripe_subscription_id: subscricao })), { onConflict: "tipo,valor", ignoreDuplicates: true });
      if (ins.error) throw ins.error;
      const donos = await admin.from("testes_click_usados").select("tipo,valor,stripe_subscription_id")
        .in("valor", valores.map((v) => v.valor));
      if (donos.error) throw donos.error;
      const lista = (donos.data ?? []) as Array<{ tipo: string; valor: string; stripe_subscription_id: string }>;
      return valores.filter((v) => lista.some((d) => d.tipo === v.tipo && d.valor === v.valor && d.stripe_subscription_id !== subscricao)).map((v) => v.tipo as TipoDado);
    },
    acabarTeste: async (id) => { await stripe.subscriptions.update(id, { trial_end: "now", payment_behavior: "error_if_incomplete", proration_behavior: "none" }); },
    cancelar: async (id) => { await stripe.subscriptions.cancel(id); },
    guardar: async (e, d) => { const u = await admin.from("subscritores").update(d).eq("email", e); if (u.error) throw u.error; },
    alertar,
    avisarTesteUsado: (e) => emailCliente(e, moldeTesteUsadoClick(URL_COMECAR_PLANO, PRECO_CLICK)),
  };
}

/** E-mail a um cliente; um erro do Resend não falha o evento (fica no log). */
async function emailCliente(email: string, m: { subject: string; html: string; text: string }): Promise<boolean> {
  try { await enviarEmail({ to: email, ...m }); return true; } catch (e) {
    console.error(`e-mail "${m.subject}" para ${await idEmail(email)} falhou: ${semSegredos((e as Error).message)}`);
    return false;
  }
}

/**
 * Cartão adicionado num Checkout em modo setup (conta-membro, acao adicionar_cartao; metadata pd_acao = cartao e
 * subscricao). Passa a ser o cartão por omissão do cliente e da subscrição, para o Stripe cobrar no fim do teste
 * (sem isto, missing_payment_method = cancel cancelava na mesma), e aplica-lhe as regras do cartão (teste_click.ts).
 */
async function aoAdicionarCartao(s: Stripe.Checkout.Session): Promise<Record<string, unknown>> {
  if (s.metadata?.pd_acao !== "cartao" || !s.metadata?.subscricao) return { ignorado: "setup sem pd_acao=cartao" };
  if (s.status !== "complete") return { ignorado: `setup ${s.status}` };
  const siId = typeof s.setup_intent === "string" ? s.setup_intent : s.setup_intent?.id;
  if (!siId) return { ignorado: "setup sem setup_intent" };
  const si = await stripe.setupIntents.retrieve(siId, { expand: ["payment_method"] });
  const pm = si.payment_method && typeof si.payment_method !== "string" ? si.payment_method : null;
  if (!pm?.card) return { ignorado: "setup sem cartão" };
  const sub = await stripe.subscriptions.retrieve(s.metadata.subscricao);
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const cliente = typeof s.customer === "string" ? s.customer : s.customer?.id;
  if (customer !== cliente) throw new Error(`setup ${s.id}: cliente diferente do da subscrição`);
  await stripe.customers.update(customer, { invoice_settings: { default_payment_method: pm.id } });
  await stripe.subscriptions.update(sub.id, { default_payment_method: pm.id });
  const linha = await admin.from("subscricoes").select("email").eq("stripe_subscription_id", sub.id).maybeSingle();
  if (linha.error) throw linha.error;
  const email = linha.data?.email ?? "";
  if (!email) return { ignorado: "subscrição desconhecida" };
  const cod = await admin.from("subscritores").select("codigo_compra").eq("email", email).maybeSingle();
  const cartao = { fingerprint: pm.card.fingerprint ?? null, funding: pm.card.funding ?? null, last4: pm.card.last4 ?? null };
  let r: Record<string, unknown>;
  if (sub.status === "trialing") {
    r = await avaliarCartaoAdicionado(depsTeste(), { email, sub: sub.id, codigo: cod.data?.codigo_compra ?? "—", cartao });
  } else {
    await depsTeste().guardar(email, { cartao_ultimos4: cartao.last4, cartao_impressao: cartao.fingerprint, cartao_tipo: cartao.funding });
    r = { teste: false, motivo: null, cobrado: null };
  }
  const resultado = await sincronizarSubscricao(sub.id, "click", false);
  return { ...resultado, cartao: { ...r, ultimos4: cartao.last4 } };
}

async function avaliarTesteDaCompra(s: Stripe.Checkout.Session, subId: string): Promise<ResultadoTeste> {
  const email = (s.customer_details?.email ?? s.customer_email ?? "").trim().toLowerCase();
  const sub = await stripe.subscriptions.retrieve(subId, { expand: ["default_payment_method"] });
  const cartao = await cartaoDaSubscricao(sub);
  const r = await avaliarTesteClick(depsTeste(), { email, sub: subId, codigo: await codigoDeCompra(s.id), emTeste: sub.status === "trialing", ofertaTerminou: ofertaTerminou(sub.created * 1000, CLICK_TRIAL_ATE), telefone: s.customer_details?.phone ?? null, loja: lojaDaSessao(s), cartao });
  return { ...r, ultimos4: cartao?.last4 ?? null };
}

// ───────────────────────────────────────────────────────────────────────
// A4 · disputas e reembolsos

/** customer da charge/disputa (nas duas formas, compat.ts); numa disputa sem customer vai-se buscar a charge. */
async function clienteDaCharge(ch: Stripe.Charge | Stripe.Dispute): Promise<string | null> {
  const direto = clienteDe(ch);
  if (direto) return direto;
  const chargeId = chargeDe(ch);
  if (!chargeId) return null;
  const c = await stripe.charges.retrieve(chargeId);
  return clienteDe(c);
}

/**
 * Marca (bloqueado_em + motivo) todos os subscritores do cliente que ainda não estejam bloqueados:
 * tem_acesso() passa a false. Um Click 'recusado' não é marcado: já não tem acesso, o reembolso foi
 * feito por nós (Reject & refund) e a área deve dizer-lhe "not confirmed", não "suspended".
 */
async function bloquearPorCliente(customer: string | null, motivo: string): Promise<number> {
  if (!customer) return 0;
  const subs = await admin.from("subscricoes").select("email").eq("stripe_customer_id", customer);
  if (subs.error) throw subs.error;
  let bloqueados = 0;
  for (const email of [...new Set((subs.data ?? []).map((s) => s.email))]) {
    const b = await admin.from("subscritores").update({ bloqueado_em: new Date().toISOString(), bloqueado_motivo: motivo })
      .eq("email", email).is("bloqueado_em", null).or("estado_click.is.null,estado_click.neq.recusado").select("email");
    if (b.error) throw b.error;
    bloqueados += b.data?.length ?? 0;
  }
  return bloqueados;
}

/**
 * Tira o bloqueio de quem só estava bloqueado por um reembolso total ("reembolso ch_…") e volta a
 * comprar. As disputas ficam bloqueadas (desbloqueio manual, depois de resolvidas). Devolve true se desbloqueou.
 */
async function desbloquearReembolso(email: string): Promise<boolean> {
  if (!email) return false;
  const d = await admin.from("subscritores").update({ bloqueado_em: null, bloqueado_motivo: null })
    .eq("email", email).not("bloqueado_em", "is", null).like("bloqueado_motivo", "reembolso %").select("email");
  if (d.error) throw d.error;
  const ok = (d.data?.length ?? 0) > 0;
  if (ok) console.log(`bloqueio por reembolso levantado a ${await idEmail(email)} (compra nova)`);
  return ok;
}

async function aoAbrirDisputa(d: Stripe.Dispute): Promise<Record<string, unknown>> {
  const customer = await clienteDaCharge(d);
  const prazo = prazoDaDisputa(d) ?? "sem prazo";
  const valor = valorTexto(d.amount, d.currency);
  const bloqueados = await bloquearPorCliente(customer, motivoBloqueio("disputa", d.id));
  await alertar(`Disputa aberta: ${valor} (responder até ${prazo})`, [
    `Disputa ${d.id}, motivo "${d.reason}", estado ${d.status}.`,
    `Cliente ${customer ?? "desconhecido"}; acesso revogado em ${bloqueados} subscritor(es).`,
    `Prazo para submeter provas: ${prazo}. Stripe → Pagamentos → Disputas.`,
    "Depois de resolvida: cancelar a subscrição no Stripe e, se for caso disso, desbloquear (update subscritores set bloqueado_em = null, bloqueado_motivo = null …).",
  ]);
  return { disputa: d.id, bloqueados, prazo };
}

/** Reembolso total → o subscritor fica marcado e sem acesso (como numa disputa); parcial → só alerta. */
async function aoReembolsar(ch: Stripe.Charge): Promise<Record<string, unknown>> {
  const customer = await clienteDaCharge(ch);
  const total = reembolsoTotal(ch);
  const valor = valorTexto(ch.amount_refunded, ch.currency);
  const bloqueados = total ? await bloquearPorCliente(customer, motivoBloqueio("reembolso", ch.id)) : 0;
  await alertar(`Reembolso ${total ? "total: acesso revogado" : "parcial"}: ${valor}`, [
    `Charge ${ch.id}, cliente ${customer ?? "desconhecido"}, reembolsado ${valor} de ${valorTexto(ch.amount, ch.currency)}.`,
    total
      ? `Acesso revogado em ${bloqueados} subscritor(es) (bloqueado_motivo = "${motivoBloqueio("reembolso", ch.id)}"). Cancelar a subscrição no Stripe para não haver nova cobrança.`
      : "Reembolso parcial: o acesso NÃO foi cortado (pode ser de boa vontade). Se encerra a relação, cancelar a subscrição no Stripe.",
  ]);
  return { reembolso: ch.id, total, bloqueados };
}

// ───────────────────────────────────────────────────────────────────────
// Boas-vindas (A3) e regresso

/** Cria o utilizador de Auth se não existir e devolve o seu id. */
// Regra em _shared/utilizador.ts (testada): perante qualquer erro de criação, vê-se primeiro se o utilizador já
// existe (eventos simultâneos da mesma compra); só há erro quando não existe mesmo.
function garantirUtilizador(email: string, userIdAtual: string | null): Promise<string | null> {
  return garantirUtilizadorCom({
    criar: async (e) => {
      const criado = await admin.auth.admin.createUser({ email: e, email_confirm: true });
      return criado.error ? { id: null, erro: { message: criado.error.message, code: criado.error.code } } : { id: criado.data.user?.id ?? null, erro: null };
    },
    // O id vem de id_utilizador (0010), que não gera link.
    idExistente: async (e) => {
      const id = await admin.rpc("id_utilizador", { p_email: e });
      return id.error ? undefined : (id.data as string | null) ?? null;
    },
    // generateLink invalidaria o link de boas-vindas acabado de enviar por outro evento: só em último recurso.
    porLink: async (e) => {
      const l = await admin.auth.admin.generateLink({ type: "magiclink", email: e, options: { redirectTo: APP_URL } });
      if (l.error) throw l.error;
      return l.data.user?.id ?? null;
    },
  }, email, userIdAtual);
}

/** Link de entrada por token_hash: só é consumido quando a página corre verifyOtp (S12). */
async function linkDeEntrada(email: string): Promise<string> {
  const l = await admin.auth.admin.generateLink({ type: "magiclink", email, options: { redirectTo: APP_URL } });
  if (l.error) throw l.error;
  const th = l.data.properties?.hashed_token;
  if (!th) throw new Error("magic link sem hashed_token");
  return `${APP_URL}${APP_URL.includes("?") ? "&" : "?"}token_hash=${encodeURIComponent(th)}&type=magiclink`;
}

/**
 * Boas-vindas com reserva atómica (reservar_boas_vindas só devolve um número
 * se houver acesso, nada enviado e nenhuma tentativa nos últimos 10 min).
 * Marca boas_vindas_em só depois de o Resend aceitar. Devolve true se enviou.
 */
async function tentarBoasVindas(email: string, tipo: "boas_vindas" | "regresso"): Promise<boolean> {
  const uid = await idEmail(email);
  let tentativa = 0;
  if (tipo === "boas_vindas") {
    const r = await admin.rpc("reservar_boas_vindas", { p_email: email, p_minutos: RESERVA_MIN });
    if (r.error) throw r.error;
    if (r.data == null) return false; // nada a fazer (já enviadas, sem acesso ou tentativa recente)
    tentativa = Number(r.data);
  }
  try {
    const s = await admin.from("subscritores").select(CAMPOS).eq("email", email).maybeSingle();
    if (s.error || !s.data) throw new Error("subscritor não encontrado");
    const sub = s.data as Subscritor;
    if (!temAcesso(sub)) return false;
    if (!sub.user_id) {
      const u = await garantirUtilizador(email, null);
      if (u) await admin.from("subscritores").update({ user_id: u }).eq("email", email);
    }
    const link = await linkDeEntrada(email);
    // Click: o texto fala do grupo de WhatsApp, não do e-mail diário (que o Click não recebe).
    if (sub.origem === "click") await enviarEmail({ to: email, ...moldeBoasVindasClick(link, MINUTOS) });
    else if (tipo === "boas_vindas") await enviarBoasVindas(email, link);
    else await enviarRegresso(email, link);
    const marca = await admin.from("subscritores")
      .update(tipo === "boas_vindas" ? { boas_vindas_em: new Date().toISOString(), boas_vindas_tentativa_em: null } : { regresso_em: new Date().toISOString() })
      .eq("email", email);
    if (marca.error) throw marca.error;
    console.log(`${tipo} enviadas a ${uid}`);
    return true;
  } catch (e) {
    console.error(`${tipo} para ${uid} falharam (tentativa ${tentativa}): ${semSegredos((e as Error).message)}`);
    if (tipo === "boas_vindas" && tentativa === MAX_TENTATIVAS) {
      await alertar("Boas-vindas sem envio após 5 tentativas", [
        `Subscritor ${uid} tem acesso mas o e-mail de boas-vindas falhou ${MAX_TENTATIVAS} vezes (ver logs de stripe-webhook).`,
        "Causa habitual: Resend em modo de teste (só entrega ao e-mail da conta) ou domínio por verificar.",
        "Depois de corrigir: POST …/stripe-webhook?reenviar_boas_vindas=<email> com x-cron-secret.",
      ]);
    }
    return false;
  }
}

/**
 * pg_cron (15 em 15 min) e modo manual: repete as boas-vindas que faltam a quem tem acesso
 * (direto, ou Click validado). O SQL filtra o que PostgREST filtra (sem envio, não bloqueado,
 * ativo/em atraso, tentativa antiga); a regra completa de acesso (origem + estado_click;
 * em atraso não tem acesso desde a 0029) aplica-se em memória com temAcesso, o espelho de tem_acesso().
 */
async function varrerBoasVindas(): Promise<Record<string, unknown>> {
  const limite = new Date(Date.now() - RESERVA_MIN * 60e3).toISOString();
  const q = await admin.from("subscritores").select(CAMPOS)
    .is("boas_vindas_em", null).is("bloqueado_em", null)
    .eq("is_test", false)   // contas de teste (0026): sem e-mails
    .in("estado", ["ativo", "teste", "em_atraso"])
    .lte("boas_vindas_tentativas", MAX_TENTATIVAS)
    .or(`boas_vindas_tentativa_em.is.null,boas_vindas_tentativa_em.lt.${limite}`)
    .limit(100);
  if (q.error) throw q.error;
  const candidatos = ((q.data ?? []) as Subscritor[]).filter(temAcesso).slice(0, 50);
  let enviadas = 0, falhadas = 0, esgotadas = 0;
  for (const s of candidatos) {
    if ((s.boas_vindas_tentativas ?? 0) >= MAX_TENTATIVAS) { esgotadas++; continue; }
    (await tentarBoasVindas(s.email, "boas_vindas")) ? enviadas++ : falhadas++;
  }
  return { ok: true, candidatos: candidatos.length, enviadas, falhadas, esgotadas };
}

/**
 * Modo de teste dos e-mails de acesso: envia o e-mail pedido (o mesmo texto e o mesmo molde dos
 * verdadeiros) SÓ para ALERT_EMAIL. O botão abre a área de membros sem link de entrada: nenhum
 * token é criado e a tabela subscritores não é lida nem alterada.
 */
async function emailDeTeste(tipo: string): Promise<Response> {
  const para = (Deno.env.get("ALERT_EMAIL") ?? "").trim();
  if (!para) return json({ erro: "ALERT_EMAIL em falta: o modo de teste não tem destinatário" }, 400);
  if (tipo === "boas_vindas") await enviarBoasVindas(para, APP_URL);
  else if (tipo === "regresso") await enviarRegresso(para, APP_URL);
  else if (tipo === "click") await enviarEmail({ to: para, ...moldeBoasVindasClick(APP_URL, MINUTOS) });
  // Pagamento em atraso (0029): os três e-mails, com um prazo de exemplo (agora + 3 dias).
  else if (tipo === "pagamento_falhou") await enviarEmail({ to: para, ...moldeFalhou(new Date(Date.now() + PRAZO_DIAS * 864e5).toISOString(), URL_PAGAMENTO) });
  else if (tipo === "ultimo_dia") await enviarEmail({ to: para, ...moldeUltimoDia(new Date(Date.now() + 864e5).toISOString(), URL_PAGAMENTO) });
  else if (tipo === "regularizado") await enviarEmail({ to: para, ...moldeRegularizado(APP_URL) });
  else return json({ erro: "teste_email desconhecido: boas_vindas, regresso, click, pagamento_falhou, ultimo_dia ou regularizado" }, 400);
  return json({ ok: true, teste: true, tipo, destinatarios: 1 });
}

/** B3: só reenvia a quem tem acesso (direto, ou Click validado); 409 com o motivo para os outros. */
async function reenviarBoasVindas(email: string): Promise<Response> {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ erro: "e-mail inválido" }, 400);
  const q = await admin.from("subscritores").select(CAMPOS).eq("email", email).maybeSingle();
  if (q.error) throw q.error;
  if (!q.data) return json({ erro: "subscritor não encontrado" }, 404);
  const s = q.data as Subscritor;
  if (!temAcesso(s)) {
    const click = s.origem === "click" ? `, click ${s.estado_click ?? "sem estado_click"}` : "";
    return json({ erro: `sem acesso (estado ${s.estado}${click}${s.bloqueado_em ? ", bloqueado" : ""}): nada a reenviar` }, 409);
  }
  // Reenvio forçado: limpa a reserva e a marca para a reserva voltar a passar.
  const limpar = await admin.from("subscritores").update({ boas_vindas_em: null, boas_vindas_tentativa_em: null }).eq("email", email);
  if (limpar.error) throw limpar.error;
  const ok = await tentarBoasVindas(email, "boas_vindas");
  return json({ ok, estado: s.estado, enviadas_antes_em: s.boas_vindas_em, boas_vindas: ok ? "enviadas" : "falharam (ver logs)" }, ok ? 200 : 502);
}

// ───────────────────────────────────────────────────────────────────────
// E-mails (quem tem acesso: direto, ou Click validado)

async function enviarBoasVindas(email: string, link: string) {
  const texto =
    `Hi! Your access is active.\n\n` +
    `Sign in to your member area with this link (it is personal and valid for ${MINUTOS} minutes):\n${link}\n\n` +
    `From tomorrow, every day at ${HORA} (Lisbon time), you receive here the day's collections.\n\n` +
    `Any question, reply to this e-mail.`;
  const html = molde(
    "Your access is active",
    `<p>Hi! Your access is active.</p>
     <p>Sign in to your member area with this button (the link is personal and valid for ${esc(MINUTOS)} minutes):</p>`,
    { texto: "Sign in to ProvenDrop", url: link },
    `From tomorrow, every day at ${esc(HORA)} (Lisbon time), you receive here the day's collections. Any question, reply to this e-mail.`,
  );
  await enviarEmail({ to: email, subject: "Welcome to ProvenDrop: your access", html, text: texto });
}

async function enviarRegresso(email: string, link: string) {
  const texto =
    `Welcome back! Your access is active again.\n\n` +
    `Sign in to your member area with this link (personal, valid for ${MINUTOS} minutes):\n${link}\n\n` +
    `Your preferences are as you left them. The day's collections arrive every day at ${HORA} (Lisbon time).`;
  const html = molde(
    "Welcome back",
    `<p>Welcome back! Your access is active again.</p>
     <p>Sign in to your member area with this button (personal, valid for ${esc(MINUTOS)} minutes):</p>`,
    { texto: "Sign in to ProvenDrop", url: link },
    `Your preferences are as you left them. The day's collections arrive every day at ${esc(HORA)} (Lisbon time).`,
  );
  await enviarEmail({ to: email, subject: "Welcome back to ProvenDrop", html, text: texto });
}
