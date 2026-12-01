// Contas de teste (subscritores.is_test, migração 0026): mantêm o acesso, mas não entram em contagens, métricas,
// e-mails nem alertas. Nas consultas ao PostgREST o filtro é .eq("is_test", false); em memória usam-se estas funções.

type ComTeste = { is_test?: boolean | null };

/** As linhas que não são contas de teste. */
export function semTeste<T extends ComTeste>(linhas: readonly T[]): T[] {
  return linhas.filter((l) => l.is_test !== true);
}

/** Os e-mails (em minúsculas) das contas de teste. */
export function emailsDeTeste(membros: readonly (ComTeste & { email: string })[]): Set<string> {
  return new Set(membros.filter((m) => m.is_test === true).map((m) => m.email.trim().toLowerCase()));
}

/** Uma subscrição pertence a uma conta de teste? (pelo e-mail) */
export function deContaDeTeste(email: string | null | undefined, teste: ReadonlySet<string>): boolean {
  return !!email && teste.has(email.trim().toLowerCase());
}
