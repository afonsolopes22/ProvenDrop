// Which follow-up e-mail (if any) a lead gets today. Pure functions, tested in escolha.test.ts.
import type { Dia } from "./textos.ts";

export interface Lead {
  email: string;
  amostra_enviada_em: string | null;
  unsubscribed_em: string | null;
  seq_dia2_em: string | null;
  seq_dia4_em: string | null;
  seq_dia5_em: string | null;
  seq_dia7_em: string | null;
}

const DIA_MS = 86_400_000;

/** Date (YYYY-MM-DD) in Europe/Lisbon of an instant. */
export function diaLisboa(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Whole hour (0–23) in Europe/Lisbon. */
export function horaLisboa(d: Date): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", hour: "2-digit", hourCycle: "h23" }).format(d));
}

/**
 * The next e-mail of the sequence for this lead, or null. Rules:
 *  - only after the sample was sent, never after unsubscribing, never to a member (`membros`: e-mails in subscritores);
 *  - day N = at least N × 24 hours after the sample;
 *  - in order (2, then 4, then 5, then 7), each at most once, and never two on the same Lisbon day: a lead who fell
 *    behind gets the next one the following day;
 *  - day 5 was added on 2026-12-14: a lead who already got day 7 ("the last e-mail in this series") gets nothing more,
 *    so day 5 is never sent after day 7.
 */
export function proximo(l: Lead, agora: Date, membros: Set<string>): Dia | null {
  if (!l.amostra_enviada_em || l.unsubscribed_em || membros.has(l.email.toLowerCase())) return null;
  const idade = agora.getTime() - new Date(l.amostra_enviada_em).getTime();
  const hoje = diaLisboa(agora);
  const hojeJa = [l.seq_dia2_em, l.seq_dia4_em, l.seq_dia5_em, l.seq_dia7_em].some((x) => x && diaLisboa(new Date(x)) === hoje);
  if (hojeJa) return null;
  if (l.seq_dia7_em) return null;
  if (!l.seq_dia2_em) return idade >= 2 * DIA_MS ? 2 : null;
  if (!l.seq_dia4_em) return idade >= 4 * DIA_MS ? 4 : null;
  if (!l.seq_dia5_em) return idade >= 5 * DIA_MS ? 5 : null;
  return idade >= 7 * DIA_MS ? 7 : null;
}

/** How many follow-ups were already sent today (Lisbon), across the four columns. */
export function enviadosHoje(leads: Lead[], agora: Date): number {
  const hoje = diaLisboa(agora);
  let n = 0;
  for (const l of leads) for (const x of [l.seq_dia2_em, l.seq_dia4_em, l.seq_dia5_em, l.seq_dia7_em]) if (x && diaLisboa(new Date(x)) === hoje) n++;
  return n;
}
