// loja-logo · leitura de um endereço de uma loja (a única parte que sai para a internet). Testada em rede.test.ts.
import { enderecoPublico, ipPublico, ipsDaResposta } from "./regras.ts";

const TEMPO_PEDIDO = 8_000;   // ms para o pedido inteiro (com redirecionamentos)
const MAX_SALTOS = 3;
const CABECALHOS = { "User-Agent": "Mozilla/5.0 (compatible; logo-fetch)", "Accept": "text/html,image/png,image/jpeg,image/webp,image/*;q=0.8,*/*;q=0.5" };

/** Os IPs (A e AAAA) de um nome. Vazio: o nome não existe. Levanta se não foi possível perguntar. */
export type Resolver = (nome: string) => Promise<string[]>;

async function peloSistema(nome: string): Promise<string[]> {
  const um = async (tipo: "A" | "AAAA") => {
    try { return await Deno.resolveDns(nome, tipo); } catch (e) { if (e instanceof Deno.errors.NotFound) return []; throw e; }
  };
  return (await Promise.all([um("A"), um("AAAA")])).flat();
}
async function porHttps(nome: string): Promise<string[]> {
  const um = async (tipo: "A" | "AAAA") => {
    const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(nome)}&type=${tipo}`, { signal: AbortSignal.timeout(4_000), headers: { "Accept": "application/dns-json" } });
    if (!r.ok) { await r.body?.cancel().catch(() => {}); throw new Error("dns " + r.status); }
    return ipsDaResposta(await r.json());
  };
  return (await Promise.all([um("A"), um("AAAA")])).flat();
}
/** Pergunta ao DNS do sistema. O resolvedor por HTTPS (externo: recebe o nome do site da loja) só é usado se o segredo
 *  DNS_POR_HTTPS for "1": está desligado por decisão do Afonso (2026-12-06) e só ele o liga. Sem ele, um runtime sem
 *  DNS faz a função responder erro "dns" sem tocar em nenhuma loja. */
export const resolverNomes: Resolver = async (nome) => {
  try { return await peloSistema(nome); } catch (e) {
    if (Deno.env.get("DNS_POR_HTTPS") !== "1") throw e;
    return await porHttps(nome);
  }
};

/** O endereço é https para um nome público E todos os IPs para onde esse nome resolve são públicos. Sem resposta do
 *  DNS, ou com um único IP interno, é recusado. */
export async function destinoPublico(url: string, resolver: Resolver): Promise<boolean> {
  if (!enderecoPublico(url)) return false;
  try {
    const ips = await resolver(new URL(url).hostname);
    return ips.length > 0 && ips.every(ipPublico);
  } catch { return false; }
}

/** Bytes de um endereço https público, até `max` (maior: cortado com `cortar`, senão recusado). null: não respondeu,
 *  respondeu com erro, ou o endereço (ou um redirecionamento) não é público. Antes de CADA pedido verifica-se o nome
 *  e os IPs para onde resolve; os redirecionamentos são seguidos à mão (no máximo 3), cada destino verificado antes de
 *  ser pedido. Nunca levanta.
 *  Limite conhecido: o pedido volta a resolver o nome; um DNS que mude a resposta entre a verificação e o pedido
 *  (rebinding) não é apanhado aqui. */
export async function ler(url: string, max: number, cortar: boolean, pedir: typeof fetch = fetch, resolver: Resolver = resolverNomes): Promise<Uint8Array | null> {
  try {
    const sinal = AbortSignal.timeout(TEMPO_PEDIDO);
    let atual = url, r: Response | null = null;
    for (let salto = 0; ; salto++) {
      if (!(await destinoPublico(atual, resolver))) return null;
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
