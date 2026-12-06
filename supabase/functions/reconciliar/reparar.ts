// Reparação automática (2026-12-06): uma subscrição que existe no Stripe e falta em public.subscricoes quer dizer que
// o evento do Stripe não chegou ao webhook (ou falhou todas as repetições). Antes, a reconciliação só avisava e o
// cliente ficava sem acesso até alguém tratar disso à mão. Agora pede ao stripe-webhook que a registe
// (POST …/stripe-webhook?sincronizar=<sub>, a mesma rotina dos eventos). Regras puras, testadas em reparar.test.ts.

/** Tempo dado ao webhook e às primeiras repetições do Stripe antes de se considerar que a subscrição falta mesmo. */
export const ESPERA_MS = 15 * 60e3;
/** Reparações por corrida: uma falha larga (chave do Stripe de outro modo, base errada) nunca regista dezenas de uma vez. */
export const MAX_REPARACOES = 5;

export interface SubStripe { id: string; estado: string; criadaMs: number }

/**
 * Ids a reparar: no Stripe, não na base, ainda vivas (ativa, em teste, em atraso ou incompleta; uma cancelada que
 * falta não dá acesso a ninguém e fica só no relatório) e criadas há mais de ESPERA_MS. As mais antigas primeiro.
 */
export function emFalta(noStripe: SubStripe[], naBase: Set<string>, agoraMs: number): string[] {
  return noStripe
    .filter((s) => !naBase.has(s.id) && s.estado !== "cancelado" && agoraMs - s.criadaMs > ESPERA_MS)
    .sort((a, b) => a.criadaMs - b.criadaMs)
    .slice(0, MAX_REPARACOES)
    .map((s) => s.id);
}

export interface Reparacao { id: string; ok: boolean; detalhe: string }

/** Pede a reparação de cada id; `pedir` devolve o estado HTTP e o corpo da resposta do webhook. Nunca lança. */
export async function reparar(ids: string[], pedir: (id: string) => Promise<{ status: number; corpo: Record<string, unknown> }>): Promise<Reparacao[]> {
  const feitas: Reparacao[] = [];
  for (const id of ids) {
    try {
      const r = await pedir(id);
      const ok = r.status === 200 && r.corpo.ok === true;
      feitas.push({ id, ok, detalhe: ok ? `estado ${r.corpo.estado ?? "?"}, origem ${r.corpo.origem ?? "?"}, acesso ${r.corpo.acesso === true ? "sim" : "não"}` : `HTTP ${r.status}` });
    } catch {
      feitas.push({ id, ok: false, detalhe: "sem resposta do webhook" });
    }
  }
  return feitas;
}

/** Linha do alerta e do relatório. */
export function linhaReparacao(r: Reparacao): string {
  return `• ${r.id}: ${r.ok ? "registada" : "reparação falhou"} (${r.detalhe})`;
}
