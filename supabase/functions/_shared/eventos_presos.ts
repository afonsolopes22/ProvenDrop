// Eventos do Stripe que o webhook recebeu e nunca acabou de processar (stripe_eventos.processado_em vazio).
// O normal é o Stripe repetir o evento e ele ficar processado em minutos; um evento REAL parado há mais de 1 hora
// quer dizer que as repetições também falharam e alguém tem de olhar. A reconciliação diária alerta o Afonso.
// Nunca para eventos de teste: cada candidato é confirmado no Stripe (livemode) e só os reais contam.

export const LIMITE_PRESO_MS = 36e5; // 1 hora
export const MAX_CANDIDATOS = 20;

export interface EventoPorProcessar { id: string; tipo: string; recebido_em: string; erro?: string | null }

/** Linha do alerta. Com a causa guardada (stripe_eventos.erro, _shared/erro_evento.ts) mostra-a ao lado do id. */
export function linhaAlerta(e: EventoPorProcessar): string {
  return `• ${e.id}${e.erro ? ` — erro: ${e.erro} —` : ""} (${e.tipo}), recebido ${e.recebido_em}`;
}

type Leitura = { data: unknown; error: unknown };
/**
 * Lê os eventos por processar com a coluna `erro`; se a leitura falhar (a coluna ainda não existe: migração 0030
 * por aplicar), lê sem ela. Se também isso falhar, lança: uma leitura falhada nunca pode parecer "0 presos".
 */
export async function lerPorProcessar(ler: (colunas: string) => PromiseLike<Leitura>): Promise<EventoPorProcessar[]> {
  let r = await ler("id,tipo,recebido_em,erro");
  if (r.error) r = await ler("id,tipo,recebido_em");
  if (r.error) throw r.error;
  return (r.data ?? []) as EventoPorProcessar[];
}

/**
 * `livemode(id)`: true = evento real; false = de teste; null = o Stripe não o conhece com esta chave (outro modo,
 * outra conta, ou apagado). Só true entra no alerta.
 */
export async function eventosPresos(linhas: EventoPorProcessar[], agoraMs: number, livemode: (id: string) => Promise<boolean | null>): Promise<EventoPorProcessar[]> {
  const velhos = linhas
    .filter((l) => agoraMs - new Date(l.recebido_em).getTime() > LIMITE_PRESO_MS)
    .sort((a, b) => a.recebido_em.localeCompare(b.recebido_em))
    .slice(0, MAX_CANDIDATOS);
  const presos: EventoPorProcessar[] = [];
  for (const l of velhos) if ((await livemode(l.id)) === true) presos.push(l);
  return presos;
}
