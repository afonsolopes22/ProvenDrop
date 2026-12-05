// Pagamento em atraso: 3 dias para regularizar (2026-12-04, migração 0029).
//
// Quando uma subscrição passa a em_atraso (stripe-webhook), fica com um prazo: prazo_pagamento = falha + 3 dias.
// Durante o prazo a área de membros só mostra o ecrã de pagamento (tem_acesso recusa em_atraso) e o e-mail diário
// não sai. E-mails ao cliente, cada um uma só vez por atraso:
//   * no dia da falha        "Your ProvenDrop payment failed — 3 days to update it"   (aviso_atraso_em)
//   * 24 h antes do prazo    "1 day left to keep your ProvenDrop access"              (aviso_ultimo_dia_em)
//   * ao pagar               "You're all set"  (os campos do atraso são limpos)
// Passado o prazo sem pagamento (tarefa horária pagamentos-atraso): a subscrição é cancelada no Stripe, fica
// 'cancelado' com acesso_fim = prazo e, no plano Click, o Afonso recebe um alerta para a Click tirar a pessoa do grupo.
//
// Lógica sem rede nem Deno.env: a base, o Stripe e o Resend entram por `deps` (stripe-webhook e pagamentos-atraso
// ligam-nos; atraso.test.ts usa uma base em memória). Os estados vivem em subscricoes (um atraso por subscrição);
// recalcular_subscritor copia prazo_pagamento para subscritores, que é o que o membro lê.

import { esc, molde, type Mensagem } from "./email.ts";

export const PRAZO_DIAS = 3;
const DIA = 864e5;

export type CampoAtraso = "aviso_atraso_em" | "aviso_ultimo_dia_em" | "corte_em";

/** A linha de subscricoes que esta lógica lê. */
export interface LinhaAtraso {
  stripe_subscription_id: string; email: string; origem: string; estado: string;
  em_atraso_desde: string | null; prazo_pagamento: string | null;
  aviso_atraso_em: string | null; aviso_ultimo_dia_em: string | null; corte_em: string | null;
}

export interface DepsAtraso {
  agora: () => number;
  /** update … set prazo_pagamento = $prazo where … and prazo_pagamento is null; devolve o prazo que ficou em vigor. */
  fixarPrazo: (subId: string, prazoIso: string) => Promise<string>;
  /** update … set <campo> = now() where … and <campo> is null; true se ESTA chamada o marcou. */
  reclamar: (subId: string, campo: CampoAtraso) => Promise<boolean>;
  libertar: (subId: string, campo: CampoAtraso) => Promise<void>;
  /** Limpa prazo e avisos onde havia prazo; `avisado` diz se o e-mail da falha tinha saído. */
  limpar: (subId: string) => Promise<{ limpou: boolean; avisado: boolean }>;
  /** O subscritor deste e-mail: conta de teste, bloqueado, e se tem porta (direto, ou Click validado). */
  membro: (email: string) => Promise<{ is_test: boolean; bloqueado: boolean; com_porta: boolean } | null>;
  enviar: (para: string, m: Omit<Mensagem, "to">) => Promise<void>;
  /** status atual da subscrição no Stripe (relida agora). */
  estadoStripe: (subId: string) => Promise<string>;
  cancelarStripe: (subId: string) => Promise<void>;
  /** estado = 'cancelado', cancel_at = fim (→ acesso_fim), em_atraso_desde = null; depois recalcular_subscritor. */
  marcarCortada: (subId: string, fimIso: string) => Promise<void>;
  /** Relê a subscrição no Stripe e grava o estado atual (o mesmo caminho dos eventos). */
  sincronizar: (subId: string) => Promise<void>;
  dadosClick: (email: string) => Promise<{ nome: string | null; telefone: string | null; loja: string | null; codigo_compra: string | null }>;
  alertar: (assunto: string, linhas: string[]) => Promise<boolean>;
  /** Para onde vai o botão "Update payment" dos e-mails (link fixo do portal do Stripe, ou a área de membros). */
  urlPagamento: string;
  appUrl: string;
}

// ── regras puras ────────────────────────────────────────────────────────────

export function prazoDe(baseIso: string): string {
  return new Date(new Date(baseIso).getTime() + PRAZO_DIAS * DIA).toISOString();
}

/** Dias que faltam para o prazo, arredondados para cima; no último dia (e no próprio instante do prazo) é 1. */
export function diasQueFaltam(prazoIso: string, agoraMs: number): number {
  return Math.max(1, Math.ceil((new Date(prazoIso).getTime() - agoraMs) / DIA));
}

/** "7 Dec": o dia do prazo no calendário de Lisboa (o mesmo formato do ecrã de pagamento, app.js). */
export function dataCurta(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", day: "numeric", month: "short" }).format(new Date(iso));
}

const RODAPE = "Questions? Reply to this e-mail.";

export function moldeFalhou(prazoIso: string, url: string): Omit<Mensagem, "to"> {
  const ate = dataCurta(prazoIso);
  const p1 = `Your last ProvenDrop payment failed. You have until ${ate} to update your payment method.`;
  const p2 = "Until then, your member area is paused and the daily e-mail is stopped. Both come back as soon as the payment goes through.";
  return {
    subject: `Your ProvenDrop payment failed — ${PRAZO_DIAS} days to update it`,
    html: molde("Your payment didn't go through", `<p>${esc(p1)}</p><p>${esc(p2)}</p>`, { texto: "Update payment", url }, RODAPE),
    text: `${p1}\n\n${p2}\n\nUpdate payment: ${url}\n\n${RODAPE}`,
  };
}

export function moldeUltimoDia(prazoIso: string, url: string): Omit<Mensagem, "to"> {
  const p1 = `Your ProvenDrop payment still hasn't gone through. Update your payment method by ${dataCurta(prazoIso)} to keep your access.`;
  const p2 = "After that, your subscription ends.";
  return {
    subject: "1 day left to keep your ProvenDrop access",
    html: molde("1 day left", `<p>${esc(p1)}</p><p>${esc(p2)}</p>`, { texto: "Update payment", url }, RODAPE),
    text: `${p1}\n\n${p2}\n\nUpdate payment: ${url}\n\n${RODAPE}`,
  };
}

export function moldeRegularizado(appUrl: string): Omit<Mensagem, "to"> {
  const p1 = "Your payment went through and your access is back.";
  return {
    subject: "You're all set",
    html: molde("You're all set", `<p>${esc(p1)}</p>`, { texto: "Open ProvenDrop", url: appUrl }, RODAPE),
    text: `${p1}\n\n${appUrl}\n\n${RODAPE}`,
  };
}

// ── passos ──────────────────────────────────────────────────────────────────

type ResultadoEmail = "enviado" | "ja_enviado" | "sem_email" | "falhou";

const avisavel = (m: { is_test: boolean; bloqueado: boolean; com_porta: boolean } | null) => !!m && !m.is_test && !m.bloqueado && m.com_porta;

/** Reserva o aviso, envia, e devolve a reserva se o Resend recusar (a tarefa horária repete). Nunca lança. */
async function avisar(deps: DepsAtraso, l: LinhaAtraso, campo: "aviso_atraso_em" | "aviso_ultimo_dia_em", msg: Omit<Mensagem, "to">): Promise<ResultadoEmail> {
  if (!(await deps.reclamar(l.stripe_subscription_id, campo))) return "ja_enviado";
  try {
    await deps.enviar(l.email, msg);
    return "enviado";
  } catch {
    await deps.libertar(l.stripe_subscription_id, campo);
    return "falhou";
  }
}

/**
 * A subscrição está em_atraso (chamado pelo webhook em cada evento que a encontre assim): fixa o prazo se ainda
 * não houver (um segundo payment_failed do mesmo atraso não o muda) e envia o e-mail da falha, uma só vez.
 * `baseIso`: o momento da falha.
 */
export async function entrouEmAtraso(deps: DepsAtraso, l: LinhaAtraso, baseIso: string): Promise<{ prazo: string; email: ResultadoEmail }> {
  const prazo = await deps.fixarPrazo(l.stripe_subscription_id, prazoDe(baseIso));
  if (!avisavel(await deps.membro(l.email))) return { prazo, email: "sem_email" };
  return { prazo, email: await avisar(deps, l, "aviso_atraso_em", moldeFalhou(prazo, deps.urlPagamento)) };
}

/** A subscrição saiu de em_atraso por ter pago: limpa prazo e avisos e, se o cliente tinha sido avisado, diz-lhe que está tudo bem. */
export async function saiuDeAtraso(deps: DepsAtraso, l: LinhaAtraso): Promise<{ limpou: boolean; email: ResultadoEmail }> {
  const r = await deps.limpar(l.stripe_subscription_id);
  if (!r.limpou || !r.avisado || !avisavel(await deps.membro(l.email))) return { limpou: r.limpou, email: "sem_email" };
  try {
    await deps.enviar(l.email, moldeRegularizado(deps.appUrl));
    return { limpou: true, email: "enviado" };
  } catch {
    return { limpou: true, email: "falhou" };
  }
}

/**
 * Fecha um atraso que acabou sem pagamento (a subscrição já está cancelada no Stripe): 'cancelado' com
 * acesso_fim = prazo (ou agora, se acabou antes do prazo) e, no plano Click, UM alerta ao Afonso. Chamado pela tarefa
 * horária depois de cancelar, e pelo webhook quando o customer.subscription.deleted chega primeiro: quem reclamar
 * corte_em é quem alerta.
 */
export async function fecharCorte(deps: DepsAtraso, l: LinhaAtraso): Promise<{ alerta: boolean }> {
  const agora = deps.agora();
  const prazoMs = l.prazo_pagamento ? new Date(l.prazo_pagamento).getTime() : agora;
  const primeiro = await deps.reclamar(l.stripe_subscription_id, "corte_em");
  await deps.marcarCortada(l.stripe_subscription_id, new Date(Math.min(prazoMs, agora)).toISOString());
  if (!primeiro || l.origem !== "click") return { alerta: false };
  const m = await deps.membro(l.email);
  if (m?.is_test) return { alerta: false };
  const d = await deps.dadosClick(l.email);
  return {
    alerta: await deps.alertar(`Click subscription ended (payment) · ${d.codigo_compra ?? "—"}`, [
      `Name: ${d.nome ?? "—"}`, `Phone: ${d.telefone ?? "—"}`, `Store: ${d.loja ?? "—"}`, `E-mail: ${l.email}`,
      "Tell Click to remove them from the WhatsApp group.",
    ]),
  };
}

export interface ResumoAtrasos { vistos: number; falhou: number; ultimo_dia: number; cortes: number; sincronizados: number; erros: number }

/**
 * Tarefa horária sobre as subscrições em_atraso: e-mail da falha a quem ainda não o recebeu (inclui a transição:
 * quem já estava em atraso sem prazo fica com agora + 3 dias), "1 day left" a 24 h do prazo, e o corte de quem
 * passou o prazo. Um erro numa subscrição não pára as outras; nada fica marcado sem ter acontecido.
 */
export async function correrAtrasos(deps: DepsAtraso, linhas: LinhaAtraso[]): Promise<ResumoAtrasos> {
  const r: ResumoAtrasos = { vistos: 0, falhou: 0, ultimo_dia: 0, cortes: 0, sincronizados: 0, erros: 0 };
  for (const l of linhas) {
    if (l.estado !== "em_atraso") continue;
    r.vistos++;
    try {
      const m = await deps.membro(l.email);
      if (m?.is_test) continue; // contas de teste (0026): nem e-mails nem Stripe
      const agora = deps.agora();
      const prazo = l.prazo_pagamento ?? await deps.fixarPrazo(l.stripe_subscription_id, new Date(agora + PRAZO_DIAS * DIA).toISOString());
      const falta = new Date(prazo).getTime() - agora;

      if (falta <= 0) {
        // Corte. Antes de cancelar, o estado é relido no Stripe: um pagamento que entrou e cujo evento ainda não
        // chegou nunca é cancelado.
        const status = await deps.estadoStripe(l.stripe_subscription_id);
        if (status === "active" || status === "trialing") { await deps.sincronizar(l.stripe_subscription_id); r.sincronizados++; continue; }
        if (status === "past_due" || status === "unpaid") await deps.cancelarStripe(l.stripe_subscription_id);
        await fecharCorte(deps, { ...l, prazo_pagamento: prazo });
        r.cortes++;
        continue;
      }
      if (!avisavel(m)) continue;
      if (!l.aviso_atraso_em) {
        if (await avisar(deps, l, "aviso_atraso_em", moldeFalhou(prazo, deps.urlPagamento)) === "enviado") r.falhou++;
      } else if (falta <= DIA && !l.aviso_ultimo_dia_em) {
        if (await avisar(deps, l, "aviso_ultimo_dia_em", moldeUltimoDia(prazo, deps.urlPagamento)) === "enviado") r.ultimo_dia++;
      }
    } catch {
      r.erros++;
    }
  }
  return r;
}
