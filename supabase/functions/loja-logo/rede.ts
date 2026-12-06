// loja-logo · leitura de um endereço de uma loja (a única parte que sai para a internet). Testada em rede.test.ts.
import { enderecoPublico } from "./regras.ts";

const TEMPO_PEDIDO = 8_000;   // ms para o pedido inteiro (com redirecionamentos)
const MAX_SALTOS = 3;
const CABECALHOS = { "User-Agent": "Mozilla/5.0 (compatible; logo-fetch)", "Accept": "text/html,image/png,image/jpeg,image/webp,image/*;q=0.8,*/*;q=0.5" };

/** Bytes de um endereço https público, até `max` (maior: cortado com `cortar`, senão recusado). null: não respondeu,
 *  respondeu com erro, ou um redirecionamento aponta para um endereço que não é público. Os redirecionamentos são
 *  seguidos à mão (no máximo 3) e cada destino é verificado ANTES de ser pedido. Nunca levanta.
 *  Limite conhecido: a verificação é pelo nome; um nome público que resolva para um IP interno não é apanhado aqui. */
export async function ler(url: string, max: number, cortar: boolean, pedir: typeof fetch = fetch): Promise<Uint8Array | null> {
  try {
    const sinal = AbortSignal.timeout(TEMPO_PEDIDO);
    let atual = url, r: Response | null = null;
    for (let salto = 0; ; salto++) {
      if (!enderecoPublico(atual)) return null;
      r = await pedir(atual, { signal: sinal, redirect: "manual", headers: CABECALHOS });
      if (r.status < 300 || r.status >= 400) break;
      const destino = r.headers.get("location");
      await r.body?.cancel().catch(() => {});
      if (!destino || salto >= MAX_SALTOS) return null;
      atual = new URL(destino, atual).toString();
    }
    if (!r.ok || !r.body) { await r.body?.cancel().catch(() => {}); return null; }
    const partes: Uint8Array[] = []; let n = 0;
    const leitor = r.body.getReader();
    while (true) {
      const { done, value } = await leitor.read();
      if (done) break;
      partes.push(value); n += value.length;
      if (n > max) { await leitor.cancel().catch(() => {}); if (!cortar) return null; break; }
    }
    const tudo = new Uint8Array(Math.min(n, max)); let p = 0;
    for (const parte of partes) { const cabe = parte.subarray(0, Math.max(0, tudo.length - p)); tudo.set(cabe, p); p += cabe.length; }
    return tudo.length ? tudo : null;
  } catch { return null; }
}
