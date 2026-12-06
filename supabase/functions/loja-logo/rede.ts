// loja-logo · leitura de um endereço de uma loja (a única parte que sai para a internet).
import { enderecoPublico } from "./regras.ts";

const TEMPO_PEDIDO = 8_000;   // ms por pedido a um site

/** Bytes de um endereço https público, até `max` (maior: cortado com `cortar`, senão recusado). null: não respondeu,
 *  respondeu com erro, ou o redirecionamento acabou num endereço que não é público. Nunca levanta. */
export async function ler(url: string, max: number, cortar: boolean): Promise<Uint8Array | null> {
  if (!enderecoPublico(url)) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(TEMPO_PEDIDO), redirect: "follow", headers: { "User-Agent": "Mozilla/5.0 (compatible; logo-fetch)", "Accept": "text/html,image/png,image/jpeg,image/webp,image/*;q=0.8,*/*;q=0.5" } });
    if (!r.ok || !r.body || !enderecoPublico(r.url)) { await r.body?.cancel().catch(() => {}); return null; }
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
