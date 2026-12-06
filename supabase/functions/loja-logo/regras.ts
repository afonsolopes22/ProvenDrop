// loja-logo · regras puras (testadas em regras.test.ts).

export const MAX_PAGINA = 500_000;      // bytes da página inicial lidos (o <head> chega; uma página maior vem cortada)
export const MAX_ORIGINAL = 4_000_000;  // bytes do ficheiro da loja (um og:image pode ser grande: é reduzido antes de ficar)
export const MAX_FINAL = 300_000;       // bytes do logo guardado
export const REDUZIR_ACIMA = 60_000;    // acima disto (e qualquer JPEG) o logo é convertido pelo Storage: WebP, 160 px
export const DIAS_ENTRE_TENTATIVAS = 7;

export type Tipo = { ext: "png" | "jpg" | "webp" | "ico"; tipo: string };

/** PNG, JPEG, WebP ou ICO pelos primeiros bytes. Tudo o resto (SVG, HTML de erro, vazio) é recusado: nunca se guarda SVG. */
export function tipoImagem(b: Uint8Array | null | undefined): Tipo | null {
  if (!b || b.length < 12) return null;
  const igual = (de: number, bytes: number[]) => bytes.every((v, i) => b[de + i] === v);
  if (igual(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { ext: "png", tipo: "image/png" };
  if (igual(0, [0xff, 0xd8, 0xff])) return { ext: "jpg", tipo: "image/jpeg" };
  if (igual(0, [0x52, 0x49, 0x46, 0x46]) && igual(8, [0x57, 0x45, 0x42, 0x50])) return { ext: "webp", tipo: "image/webp" };
  if (igual(0, [0x00, 0x00, 0x01, 0x00])) return { ext: "ico", tipo: "image/x-icon" };
  return null;
}

/** dominio como em public.lojas: minúsculas, sem esquema nem caminho. */
export const dominioValido = (d: string | null | undefined): boolean => {
  const s = String(d ?? "");
  return s.length <= 253 && /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s);
};

/** Só https para um nome público: nunca um IP, localhost, um nome sem ponto ou uma rede interna. */
export function enderecoPublico(url: string | null | undefined): boolean {
  let u: URL;
  try { u = new URL(String(url ?? "")); } catch { return false; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return false;
  const h = u.hostname.toLowerCase();
  if (!h.includes(".") || h.startsWith("[") || /^[0-9.]+$/.test(h)) return false;
  return !/(^|\.)(localhost|local|internal|lan|home|corp|intranet|test|invalid|example)$/.test(h) && !h.endsWith(".supabase.co") && !h.endsWith(".supabase.internal");
}

const desescapar = (s: string): string =>
  s.replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#x2f;/gi, "/").replace(/&#47;/g, "/").replace(/&#39;/g, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">");

function atributos(tag: string): Record<string, string> {
  const a: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) a[m[1].toLowerCase()] = desescapar(m[2] ?? m[3] ?? m[4] ?? "");
  return a;
}

/** Onde procurar o logo, do melhor para o pior: apple-touch-icon, o rel=icon maior, os caminhos habituais e, antes de
 *  desistir, a imagem de partilha (og:image / twitter:image). Só https públicos, nunca SVG, sem repetidos. */
export function candidatos(html: string | null | undefined, base: string): string[] {
  const pagina = String(html ?? "");
  const junta = (href: string): string => { try { return new URL(href.trim(), base).toString(); } catch { return ""; } };
  const icones: { peso: [number, number, number]; url: string }[] = [];
  let i = 0;
  for (const m of pagina.matchAll(/<link\b[^>]*>/gi)) {
    const a = atributos(m[0]), rel = (a.rel ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    i++;
    if (!a.href || rel.includes("mask-icon") || !rel.some((r) => r === "icon" || r.startsWith("apple-touch-icon"))) continue;
    const lado = Math.max(0, ...[...(a.sizes ?? "").matchAll(/(\d+)x\d+/gi)].map((x) => Number(x[1])));
    icones.push({ peso: [rel.some((r) => r.startsWith("apple-touch-icon")) ? 0 : 1, -lado, i], url: junta(a.href) });
  }
  icones.sort((x, y) => x.peso[0] - y.peso[0] || x.peso[1] - y.peso[1] || x.peso[2] - y.peso[2]);
  const partilha: string[] = [];
  for (const chave of ["og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"]) {
    for (const m of pagina.matchAll(/<meta\b[^>]*>/gi)) {
      const a = atributos(m[0]);
      if ((a.property ?? a.name ?? "").toLowerCase() === chave && a.content) partilha.push(junta(a.content));
    }
  }
  const todos = [...icones.map((x) => x.url), junta("/apple-touch-icon.png"), junta("/favicon.ico"), ...partilha];
  const vistos = new Set<string>();
  return todos.filter((u) => {
    if (!u || vistos.has(u) || !enderecoPublico(u) || /\.svgz?$/i.test(new URL(u).pathname)) return false;
    vistos.add(u);
    return true;
  }).slice(0, 8);
}

/** fotos/lojas/<domínio>-<token>.<ext>: o formato que a migração 0032 aceita em lojas.logo_url. */
export const caminhoLogo = (dominio: string, token: string, ext: string): string => `lojas/${dominio}-${token}.${ext}`;
export const urlPublica = (supabaseUrl: string, caminho: string): string => `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/fotos/${caminho}`;
/** Transformação do Storage (do lado do servidor): cabe em 160×160, sem recorte, no formato de origem. */
export const urlReduzida = (supabaseUrl: string, caminho: string): string =>
  `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/render/image/public/fotos/${caminho}?width=160&height=160&resize=contain&quality=80`;
/** Passa pela transformação do Storage (que devolve WebP pequeno): tudo o que pesa mais do que um ícone e todos os
 *  JPEG. Um PNG ou WebP pequeno fica como vem. Um ICO não pode ser transformado: fica como vem (até MAX_FINAL). */
export const precisaReduzir = (bytes: number, ext: string): boolean => ext !== "ico" && (ext === "jpg" || bytes > REDUZIR_ACIMA);

/** Antes desta data a loja já foi tentada há pouco: só volta a ser tentada passada uma semana. */
export const tentarAntesDe = (agora: Date): string => new Date(agora.getTime() - DIAS_ENTRE_TENTATIVAS * 86_400_000).toISOString();

export const limiteValido = (v: unknown): number => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 25) : 10;
};

/** Comparação em tempo constante (SHA-256 dos dois valores). Sem valor esperado nada é aceite. */
export async function mesmoSegredo(dado: string | null | undefined, esperado: string | null | undefined): Promise<boolean> {
  if (!esperado) return false;
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([h(String(esperado)), h(String(dado ?? ""))]);
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a[i] ^ b[i];
  return dif === 0;
}
