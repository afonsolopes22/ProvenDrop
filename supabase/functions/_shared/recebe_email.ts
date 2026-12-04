// Quem recebe o e-mail diário (decisão de 2026-12-04). Espelho de public.recebe_email_diario() (0028).
//
// Só recebe quem PAGOU e enquanto o período pago não acabou. É uma regra diferente de temAcesso (acesso.ts), que
// deixa entrar na área de membros quem está em atraso há menos de 7 dias ou em teste grátis: esses NÃO recebem o
// e-mail. Recebe quem cumpre tudo:
//   · não é conta de teste (is_test) nem está bloqueado;
//   · plano Platform (origem 'direto'), ou plano Click já validado (origem 'click' e estado_click 'validado');
//   · e um destes:
//       a) estado 'ativo' e periodo_fim no futuro. Sem periodo_fim guardado (linhas anteriores à migração 0025 que
//          ainda não tiveram nenhum evento do Stripe) a resposta é "confirmar": só recebe se o Stripe disser que a
//          subscrição está ativa e com a última fatura paga (destinatariosDoEmailDiario). Na função SQL, sem
//          periodo_fim = não recebe;
//       b) estado 'cancelado' e acesso_fim no futuro (cancelou mas o mês já estava pago): recebe até esse dia.
// Não recebe: em_atraso (pagamento falhado), teste, incompleto, Click pendente ou recusado.
//
// Como o stripe-webhook escreve estes campos (sincronizarSubscricao + recalcular_subscritor):
//   · renovação paga → estado 'ativo', periodo_fim = fim do novo período;
//   · pagamento falhado → Stripe past_due/unpaid → 'em_atraso' (periodo_fim já aponta para o período novo, por pagar);
//   · cancelar no fim do período → o Stripe mantém 'active' até lá: estado 'ativo', acesso_fim = periodo_fim (caso a);
//     no dia, o Stripe apaga a subscrição → 'cancelado' com acesso_fim já passado → deixa de receber.

export interface LinhaEmail {
  email: string;
  origem: string | null;
  estado: string | null;
  estado_click: string | null;
  bloqueado_em: string | null;
  is_test: boolean | null;
  periodo_fim: string | null;
  acesso_fim: string | null;
  stripe_subscription_id?: string | null;
  em_atraso_desde?: string | null;
}

export type Recebe = "sim" | "nao" | "confirmar";

const noFuturo = (v: string | null | undefined, agoraMs: number): boolean => {
  if (!v) return false;
  const t = new Date(v).getTime();
  return Number.isFinite(t) && t > agoraMs;
};

export function recebeEmailDiario(s: LinhaEmail | null | undefined, agoraMs = Date.now()): Recebe {
  if (!s || s.is_test === true || s.bloqueado_em) return "nao";
  const plano = s.origem === "direto" || (s.origem === "click" && s.estado_click === "validado");
  if (!plano) return "nao";
  if (s.estado === "ativo") {
    if (s.periodo_fim) return noFuturo(s.periodo_fim, agoraMs) ? "sim" : "nao";
    return s.stripe_subscription_id ? "confirmar" : "nao";
  }
  if (s.estado === "cancelado") return noFuturo(s.acesso_fim, agoraMs) ? "sim" : "nao";
  return "nao";
}

/**
 * As linhas que recebem, pela ordem em que vieram. `confirmarPago(id)` pergunta ao Stripe se a subscrição está ativa
 * e paga; só é chamada para quem não tem periodo_fim guardado. Sem ela (null), ou se falhar, essa pessoa não recebe:
 * um erro do Stripe nunca trava o envio para os outros.
 */
export async function destinatariosDoEmailDiario<T extends LinhaEmail>(
  linhas: readonly T[], agoraMs: number, confirmarPago: ((subscricaoId: string) => Promise<boolean>) | null,
): Promise<T[]> {
  const fora: T[] = [];
  for (const l of linhas) {
    const r = recebeEmailDiario(l, agoraMs);
    if (r === "sim") { fora.push(l); continue; }
    if (r !== "confirmar" || !confirmarPago || !l.stripe_subscription_id) continue;
    try {
      if (await confirmarPago(l.stripe_subscription_id)) fora.push(l);
    } catch (e) {
      console.warn(`e-mail diário: não foi possível confirmar a subscrição no Stripe (${(e as Error).message.slice(0, 120)}); fica de fora hoje`);
    }
  }
  return fora;
}

/**
 * Pergunta ao Stripe: a subscrição está 'active' e a última fatura está paga? (API REST, sem SDK.)
 * Devolve null quando não há chave (não há como confirmar).
 */
export function confirmadorStripe(chave: string | undefined | null): ((subscricaoId: string) => Promise<boolean>) | null {
  if (!chave) return null;
  return async (id: string) => {
    const r = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(id)}?expand[]=latest_invoice`, {
      headers: { Authorization: `Bearer ${chave}` },
    });
    if (!r.ok) throw new Error(`Stripe ${r.status}`);
    const sub = await r.json() as { status?: string; latest_invoice?: { status?: string } | string | null };
    const fatura = typeof sub.latest_invoice === "object" && sub.latest_invoice ? sub.latest_invoice.status : null;
    return sub.status === "active" && fatura === "paid";
  };
}
