// "Alerts on your saved collections" (2026-12-12, migração 0044): os alertas novos das coleções que cada membro
// guardou (Saved, 0041), para a secção do fim do e-mail diário. Testes: alertas.test.ts (o fluxo inteiro).
//
// A rotina da noite grava os sinais do dia em colecao_sinais e marca com alertar = true os que são para avisar (ela
// garante que cada coleção e tipo só é avisado 1 vez em 7 dias: aqui não se repete essa conta). O e-mail das 09:00
// leva os do ÚLTIMO dia da tabela, e só se esse dia for ONTEM (dia de Lisboa): se a rotina falhou, o último dia é
// anteontem, esses alertas já foram no e-mail de ontem e a secção não aparece.
//
// Cada linha: o nome da coleção (de feed_dia, pelo link_colecao, sem o nome da loja: limparTitulo), o texto do alerta
// (/sinais.js, o mesmo ficheiro dos selos da área de membros) e o link da página da coleção na área de membros
// (APP_URL?c=<id_curto>, o endereço que a área já usa). Uma coleção retirada, sem página ou sem linha em feed_dia
// não tem linha: nunca o link nem a loja no lugar do nome.
//
// Pico (migração 0045): a linha "peak season in FR in ~5 weeks: launch now" sai dos países com "alerta": true dentro do
// detalhe (não do 1.º da lista), e só de linhas com alertar = true, como as outras. Os outros tipos da 0045
// (kpi_colecao, idade_anuncios, todo_ano, cpc_categoria) não têm texto de alerta: nunca vão ao e-mail.
//
// Nada disto pode travar o e-mail diário: quem chama trata qualquer erro como "sem alertas".

import type { SupabaseClient } from "npm:@supabase/supabase-js@2.49.1";
import "../../../titulo.js";
import "../../../sinais.js";
const limparTitulo = (globalThis as unknown as { pdLimparTitulo: (c?: string | null, loja?: string | null, link?: string | null) => string }).pdLimparTitulo;
const textoAlerta = (globalThis as unknown as { pdSinais: { alerta: (tipo: string, detalhe: unknown) => string } }).pdSinais.alerta;

/** Uma linha da secção: "• <nome> — <texto>", ligada a <url>. */
export interface Alerta { nome: string; texto: string; url: string }

/** No máximo estas linhas por e-mail; as restantes: "+N more in your Saved". */
export const MAX_ALERTAS = 10;
/** A ordem das linhas da mesma coleção. */
const ORDEM = ["parou", "queda", "concorrencia", "expansao", "pico"];
/** Links por pedido: o endereço do pedido não cresce com o número de coleções. */
const LOTE = 15, PAG = 1000;

/** O dia anterior a um dia AAAA-MM-DD (sem fusos: o dia já vem de Lisboa). */
export function ontem(dia: string): string {
  return new Date(Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10)) - 1)).toISOString().slice(0, 10);
}

/** Lê todas as linhas de uma consulta, em páginas de 1000 (o limite do PostgREST). */
// deno-lint-ignore no-explicit-any
async function tudo<T>(consulta: (de: number, ate: number) => PromiseLike<{ data: any; error: { message: string } | null }>): Promise<T[]> {
  const fora: T[] = [];
  for (let de = 0; de < 50 * PAG; de += PAG) {
    const { data, error } = await consulta(de, de + PAG - 1);
    if (error) throw new Error(error.message);
    fora.push(...((data ?? []) as T[]));
    if (!data || data.length < PAG) break;
  }
  return fora;
}

/**
 * user_id → os alertas desse membro (pela ordem do nome da coleção). Vazio quando o último dia da tabela não é ontem,
 * quando não há linhas com alertar, ou quando ninguém guardou essas coleções. `hoje` é o dia de Lisboa (AAAA-MM-DD).
 * Lança se a base falhar (tabela em falta incluída): quem chama envia o e-mail sem a secção.
 */
export async function alertasPorMembro(admin: SupabaseClient, hoje: string, appUrl: string): Promise<Map<string, Alerta[]>> {
  const fora = new Map<string, Alerta[]>();
  const ult = await admin.from("colecao_sinais").select("dia").order("dia", { ascending: false }).limit(1).maybeSingle();
  if (ult.error) throw new Error(ult.error.message);
  if (!ult.data || String(ult.data.dia) !== ontem(hoje)) return fora;
  const dia = String(ult.data.dia);

  type Sinal = { link_colecao: string; tipo: string; detalhe: unknown };
  const sinais = await tudo<Sinal>((de, ate) =>
    admin.from("colecao_sinais").select("link_colecao,tipo,detalhe").eq("dia", dia).eq("alertar", true).order("link_colecao").order("tipo").range(de, ate));
  // só os que dão uma linha (um detalhe que não serve, ou um tipo sem alerta, fica de fora)
  const porLink = new Map<string, { tipo: string; texto: string }[]>();
  for (const x of sinais) {
    const texto = textoAlerta(x.tipo, x.detalhe);
    if (!texto || !x.link_colecao) continue;
    if (!porLink.has(x.link_colecao)) porLink.set(x.link_colecao, []);
    porLink.get(x.link_colecao)!.push({ tipo: x.tipo, texto });
  }
  if (!porLink.size) return fora;

  const links = [...porLink.keys()];
  const guardadas: { user_id: string; link_colecao: string }[] = [];
  type Feed = { id_curto: string | null; colecao: string | null; loja: string | null; link_colecao: string; dia: string; retirada: boolean | null };
  const feed: Feed[] = [];
  for (let i = 0; i < links.length; i += LOTE) {
    const lote = links.slice(i, i + LOTE);
    guardadas.push(...await tudo<{ user_id: string; link_colecao: string }>((de, ate) =>
      admin.from("colecoes_guardadas").select("user_id,link_colecao").in("link_colecao", lote).order("user_id").order("link_colecao").range(de, ate)));
  }
  if (!guardadas.length) return fora;
  const comDono = [...new Set(guardadas.map((g) => g.link_colecao))];
  for (let i = 0; i < comDono.length; i += LOTE) {
    const lote = comDono.slice(i, i + LOTE);
    feed.push(...await tudo<Feed>((de, ate) =>
      admin.from("feed_dia").select("id_curto,colecao,loja,link_colecao,dia,retirada").in("link_colecao", lote).order("dia", { ascending: false }).order("ordem").range(de, ate)));
  }
  // o nome e a página: o envio mais recente da coleção; uma coleção retirada (em qualquer envio) não tem linha
  const retiradas = new Set(feed.filter((f) => f.retirada === true).map((f) => f.link_colecao));
  const pagina = new Map<string, { nome: string; url: string }>();
  for (const f of feed) {
    if (pagina.has(f.link_colecao) || retiradas.has(f.link_colecao) || !f.id_curto) continue;
    const nome = limparTitulo(f.colecao, f.loja, f.link_colecao);
    if (!nome) continue;
    pagina.set(f.link_colecao, { nome, url: `${appUrl}${appUrl.includes("?") ? "&" : "?"}c=${encodeURIComponent(f.id_curto)}` });
  }

  for (const g of guardadas) {
    const p = pagina.get(g.link_colecao);
    if (!p || !g.user_id) continue;
    if (!fora.has(g.user_id)) fora.set(g.user_id, []);
    const linhas = porLink.get(g.link_colecao)!.slice().sort((a, b) => ORDEM.indexOf(a.tipo) - ORDEM.indexOf(b.tipo));
    for (const l of linhas) fora.get(g.user_id)!.push({ nome: p.nome, texto: l.texto, url: p.url });
  }
  for (const l of fora.values()) l.sort((a, b) => a.nome.localeCompare(b.nome, "en"));
  return fora;
}
