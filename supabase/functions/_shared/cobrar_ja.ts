// Cartão novo durante um atraso → a fatura em aberto é cobrada logo (2026-12-04, decisão do Afonso).
//
// O Stripe só usa o cartão novo na tentativa seguinte do seu calendário, e depois da última tentativa não cobra mais:
// um cliente que atualiza o cartão dentro dos 3 dias (_shared/atraso.ts) podia ficar à espera, ou ser cortado, sem que
// ninguém lhe cobrasse. Aqui, quando o webhook vê um cartão novo (customer.updated com outro cartão por omissão,
// payment_method.attached, ou a subscrição a mudar de default_payment_method), paga-se a fatura em aberto com ESSE
// cartão e relê-se a subscrição: fica 'ativo', os campos do atraso são limpos e sai o "You're all set".
//
// Só dentro do prazo, só em_atraso por cortar, nunca em contas de teste. Um cartão recusado não é um erro: fica tudo
// como estava (o invoice.payment_failed que o Stripe envia a seguir não mexe no prazo). Sem rede nem Deno.env: o Stripe
// e a base entram por `deps` (stripe-webhook liga-os; cobrar_ja.test.ts usa memória).

export interface LinhaCobrar {
  stripe_subscription_id: string; email: string; estado: string;
  prazo_pagamento: string | null; corte_em: string | null;
}

export interface DepsCobrar {
  agora: () => number;
  membro: (email: string) => Promise<{ is_test: boolean } | null>;
  /** ids das faturas 'open' da subscrição. */
  faturasAbertas: (subId: string) => Promise<string[]>;
  /** Quando o evento não traz o cartão: o cartão por omissão do cliente (ou, sem ele, o da subscrição). */
  metodoPorOmissao: (subId: string) => Promise<string | null>;
  /** invoices.pay com este cartão; lança se o pagamento não entrar. */
  pagar: (faturaId: string, pm: string) => Promise<void>;
  /** subscription.default_payment_method = pm (as renovações seguintes usam o cartão novo). */
  fixarMetodo: (subId: string, pm: string) => Promise<void>;
  /** Relê a subscrição no Stripe e grava o estado atual (o mesmo caminho dos eventos). */
  sincronizar: (subId: string) => Promise<void>;
}

export interface ResumoCobrar { vistas: number; pagas: number; recusadas: number; erros: number }

export async function cobrarAposCartaoNovo(deps: DepsCobrar, linhas: LinhaCobrar[], pm: string | null): Promise<ResumoCobrar> {
  const r: ResumoCobrar = { vistas: 0, pagas: 0, recusadas: 0, erros: 0 };
  for (const l of linhas) {
    if (l.estado !== "em_atraso" || l.corte_em) continue;
    if (l.prazo_pagamento && new Date(l.prazo_pagamento).getTime() <= deps.agora()) continue; // fora do prazo: o corte trata
    try {
      if ((await deps.membro(l.email))?.is_test) continue;
      r.vistas++;
      const cartao = pm ?? await deps.metodoPorOmissao(l.stripe_subscription_id);
      if (!cartao) continue;
      const abertas = await deps.faturasAbertas(l.stripe_subscription_id);
      if (!abertas.length) continue;
      let recusou = false;
      for (const f of abertas) {
        try { await deps.pagar(f, cartao); } catch { recusou = true; break; }
      }
      if (recusou) { r.recusadas++; continue; }
      r.pagas++;
      try { await deps.fixarMetodo(l.stripe_subscription_id, cartao); } catch { /* o pagamento entrou; o cartão por omissão do cliente continua a valer */ }
      await deps.sincronizar(l.stripe_subscription_id);
    } catch {
      r.erros++;
    }
  }
  return r;
}
