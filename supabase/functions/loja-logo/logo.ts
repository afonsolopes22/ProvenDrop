// loja-logo · o percurso de uma loja, sem rede nem Storage próprios (recebe-os): testado em logo.test.ts.
import { caminhoLogo, candidatos, MAX_FINAL, MAX_ORIGINAL, MAX_PAGINA, precisaReduzir, tipoImagem } from "./regras.ts";

export type Meios = {
  /** Bytes de um endereço https público, até `max`; maior: cortado (cortar) ou recusado. null: não respondeu. */
  ler: (url: string, max: number, cortar: boolean) => Promise<Uint8Array | null>;
  /** Guarda no bucket "fotos". */
  guardar: (caminho: string, bytes: Uint8Array, tipo: string) => Promise<void>;
  /** A versão reduzida (160 px) de um ficheiro já guardado, ou null. */
  reduzir: (caminho: string) => Promise<Uint8Array | null>;
  apagar: (caminho: string) => Promise<void>;
  token: () => string;
};

/** Procura o logo da loja, guarda-o e devolve o caminho no bucket; null quando a loja fica sem logo (por agora). */
export async function logoDaLoja(dominio: string, m: Meios): Promise<string | null> {
  const base = `https://${dominio}/`;
  const pagina = await m.ler(base, MAX_PAGINA, true);
  const html = pagina ? new TextDecoder("utf-8", { fatal: false }).decode(pagina) : "";
  for (const url of candidatos(html, base)) {
    const bytes = await m.ler(url, MAX_ORIGINAL, false);
    const t = tipoImagem(bytes);
    if (!bytes || !t) continue;   // SVG, página de erro, nada: o candidato seguinte
    if (!precisaReduzir(bytes.length, t.ext)) {
      if (bytes.length > MAX_FINAL) continue;   // um ICO enorme
      const caminho = caminhoLogo(dominio, m.token(), t.ext);
      await m.guardar(caminho, bytes, t.tipo);
      return caminho;
    }
    // grande (quase sempre o og:image): guarda-se o original num caminho provisório, pede-se ao Storage a versão
    // pequena e só essa fica
    const provisorio = caminhoLogo(dominio, m.token(), t.ext).replace(/^lojas\//, "lojas/tmp/");
    await m.guardar(provisorio, bytes, t.tipo);
    try {
      const pequeno = await m.reduzir(provisorio);
      const tp = tipoImagem(pequeno);
      if (!pequeno || !tp || pequeno.length > MAX_FINAL) continue;
      const caminho = caminhoLogo(dominio, m.token(), tp.ext);
      await m.guardar(caminho, pequeno, tp.tipo);
      return caminho;
    } finally {
      await m.apagar(provisorio).catch(() => {});
    }
  }
  return null;
}
