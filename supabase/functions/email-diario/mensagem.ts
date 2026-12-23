// O e-mail diário: assunto, HTML e texto (testado em mensagem.test.ts; o index.ts só o envia).
//
// O mesmo e-mail para os dois planos. Quem é do plano Click leva, no fim, a linha LINHA_CLICK (2026-12-04).
// Quem guardou coleções com alertas novos leva, depois da lista, a secção "Alerts on your saved collections"
// (2026-12-12; alertas.ts): uma linha por alerta, ligada à página da coleção. Sem alertas, o e-mail é o de sempre.
// Cada linha: estado, coleção, nicho, mercado, "N Meta + N Google ads", dias, alcance e "kit ready". Nunca o nome
// da loja nem o anunciante Google: o título passa por limparTitulo (/titulo.js).

import { botaoHtml, esc, molde, type Mensagem } from "../_shared/email.ts";
import { aprovada as regraAprovada, cabecalho, porqueFunciona, situacao } from "./estado.ts";
import { type Alerta, MAX_ALERTAS } from "./alertas.ts";
// Títulos sem o nome da loja: o MESMO ficheiro que a área de membros carrega (/titulo.js, script clássico que
// regista globalThis.pdLimparTitulo). Testes: ../_shared/titulo.test.ts.
import "../../../titulo.js";
const limparTitulo = (globalThis as unknown as { pdLimparTitulo: (c?: string | null, loja?: string | null, link?: string | null) => string }).pdLimparTitulo;

export interface Item {
  ordem: number; nicho: string | null; colecao: string | null; mercado_destaque: string | null;
  paises_ads: string[] | null; estado: string | null; alcance_eu: number | null;
  anuncios_ativos: number | null; anuncios_meta: number | null; anuncios_google: number | null;
  dias_ativo: number | null; data_inicio: string | null;
  zip_url: string | null; zip_path: string | null; kit_pronto: boolean | null;
  veredito: string | null; // só para decidir "approved" (estado.ts); o texto do veredito não vai no e-mail
  loja: string | null; link_colecao: string | null; // só para limpar o título: nunca vão no e-mail
  porque_funciona: string | null; // "Why it's working" (0015): por baixo da linha de métricas
  tipo?: string | null; // 'colecao' | 'produto' (0051); sem valor (antes da migração) é uma coleção
}

/** 2026-12-23: a lista pode trazer um produto (feed_dia.tipo = 'produto'), sempre depois das coleções. */
export const ehProduto = (i: Item) => (i.tipo ?? "").trim().toLowerCase() === "produto";
/** "2 collections", "1 collection and 1 product", "1 product": conta pelo tipo, nunca pela posição. */
export function quantos(itens: Item[]): string {
  const p = itens.filter(ehProduto).length, c = itens.length - p;
  const col = `${c} ${c === 1 ? "collection" : "collections"}`;
  if (!p) return col;
  return [c ? col : "", `${p} ${p === 1 ? "product" : "products"}`].filter(Boolean).join(" and ");
}

/** Só no e-mail de quem é do plano Click, no fim da lista. */
export const LINHA_CLICK = "You also get this list in the Click WhatsApp group.";

/** Os nichos são guardados com os rótulos portugueses da rotina; o e-mail é em inglês. */
const NICHO: Record<string, string> = {
  "joalharia": "Women's jewellery", "house decor": "Home decoration",
  "roupa feminina": "Women's fashion", "roupa masculina": "Men's fashion",
};
const nicho = (i: Item) => NICHO[(i.nicho ?? "").trim().toLowerCase()] ?? (i.nicho ?? "").trim();

const k = (n: number | null) => n == null || n <= 0 ? "" : n >= 1000 ? `${Math.round(n / 1000)}k people` : `${Math.round(n)} people`;
export const aprovada = (i: Item) => regraAprovada(i.estado, i.veredito);
const mercado = (i: Item) => i.mercado_destaque || (i.paises_ads?.[0] ?? "");
/** Dias contados até hoje quando há data_inicio; senão o valor da análise. */
function dias(i: Item): string {
  if (i.data_inicio) {
    const n = Math.floor((Date.now() - new Date(i.data_inicio + "T12:00:00Z").getTime()) / 864e5);
    if (Number.isFinite(n) && n >= 0) return `${n} days`;
  }
  if (ehProduto(i) && !(Number(i.dias_ativo) > 0)) return ""; // num produto um 0 é "não medido": não aparece
  return i.dias_ativo != null ? `${i.dias_ativo} days at analysis` : "";
}

/** "12 Meta + 5 Google ads". Linhas antigas (sem anuncios_meta/google): anuncios_ativos eram Meta. */
function anuncios(i: Item): string {
  const meta = i.anuncios_meta ?? i.anuncios_ativos;
  const google = i.anuncios_google ?? 0;
  if (meta == null && !google) return "";
  if (ehProduto(i)) { // num produto só o que foi medido: nunca "0 Meta + 0 Google ads"
    const partes = [Number(meta) > 0 ? `${meta} Meta` : "", google > 0 ? `${google} Google` : ""].filter(Boolean);
    return partes.length ? `${partes.join(" + ")} ads` : "";
  }
  return `${meta ?? 0} Meta + ${google} Google ads`;
}
const temKit = (i: Item) => i.kit_pronto === true || !!(i.zip_path || i.zip_url);

function linhaTexto(i: Item): string {
  const sit = situacao(i.estado, i.veredito), ok = sit === "aprovada";
  // título sem o nome da loja (titulo.js); igual ao nicho → uma só vez (estado.ts, cabecalho)
  const prod = ehProduto(i);
  const cab = (prod ? "Product: " : "") + cabecalho(limparTitulo(i.colecao, i.loja, i.link_colecao) || (prod ? "Product" : "Collection"), nicho(i), mercado(i));
  const partes = [
    ok ? "" : sit === "nova" ? "new · confirmation tomorrow" : "under observation",
    anuncios(i),
    dias(i),
    k(i.alcance_eu),
    temKit(i) ? "kit ready" : "",
  ].filter(Boolean);
  return `${ok ? "🟢" : "🟡"} ${cab}${partes.length ? ` — ${partes.join(" · ")}` : ""}`;
}
/** Versão em texto simples: a linha e, quando há, "Why it's working: …" por baixo. */
function linhaTextoCompleta(i: Item): string {
  const pq = porqueFunciona(i.porque_funciona);
  return linhaTexto(i) + (pq ? `\n   Why it's working: ${pq}` : "");
}

/** Uma linha da lista: a bola numa coluna de largura fixa e o texto noutra, para todos os itens ficarem
 *  alinhados da mesma maneira em qualquer cliente de e-mail (o título e o detalhe começam na mesma coluna). */
function linhaHtml(i: Item): string {
  const t = linhaTexto(i);
  const [bola, resto] = [t.slice(0, 2), t.slice(3)];
  const [cab, det] = resto.split(" — ");
  const td = "padding:0 0 14px;vertical-align:top;font-size:16px;line-height:1.5";
  const pq = porqueFunciona(i.porque_funciona);
  const porque = pq ? `<br><span style="color:#1F6B42;font-size:14px"><b>Why it’s working:</b> ${esc(pq)}</span>` : "";
  return `<tr><td width="28" style="width:28px;${td}">${bola}</td><td style="${td}"><b>${esc(cab)}</b>${det ? `<br><span style="color:#5C645E">${esc(det)}</span>` : ""}${porque}</td></tr>`;
}
const listaHtml = (itens: Item[]) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;margin:0">${itens.map(linhaHtml).join("")}</table>`;

/** O título da secção dos alertas das coleções guardadas. */
export const TITULO_ALERTAS = "Alerts on your saved collections";
const maisAlertas = (a: Alerta[]) => a.length > MAX_ALERTAS ? `+${a.length - MAX_ALERTAS} more in your Saved` : "";
/** Texto simples: o título, "• <nome> — <alerta>" e, por baixo de cada uma, o endereço da página da coleção. */
function alertasTexto(a: Alerta[]): string {
  const mais = maisAlertas(a);
  return `\n\n${TITULO_ALERTAS}\n` + a.slice(0, MAX_ALERTAS).map((x) => `• ${x.nome} — ${x.texto}\n  ${x.url}`).join("\n") + (mais ? `\n${mais}` : "");
}
/** HTML: a mesma tabela de duas colunas da lista (o ponto numa coluna fixa); o nome é o link para a página. */
function alertasHtml(a: Alerta[]): string {
  const td = "padding:0 0 8px;vertical-align:top;font-size:15px;line-height:1.5";
  const mais = maisAlertas(a);
  return `<p style="margin:26px 0 10px;padding-top:18px;border-top:1px solid #E2E8E6;font-size:16px;font-weight:700">${esc(TITULO_ALERTAS)}</p>` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;margin:0">` +
    a.slice(0, MAX_ALERTAS).map((x) => `<tr><td width="18" style="width:18px;${td}">•</td><td style="${td}"><a href="${esc(x.url)}" style="color:#1F6B42;font-weight:600;text-decoration:underline">${esc(x.nome)}</a> — ${esc(x.texto)}</td></tr>`).join("") +
    `</table>` + (mais ? `<p style="margin:2px 0 0;font-size:14px;color:#5C645E">${esc(mais)}</p>` : "");
}

export interface Contexto {
  ddmm: string;      // "04/12", no assunto
  hoje: string;      // "Friday, 4 December" (estado.ts, dataPorExtenso)
  appUrl: string;    // o link do botão: a área de membros
  click: boolean;    // plano Click: acrescenta LINHA_CLICK no fim da lista
  alertas?: Alerta[]; // alertas novos das coleções que ESTE membro guardou; vazio ou em falta: sem secção
}

/** A mensagem do dia, sem destinatário. `click` só acrescenta a linha do grupo de WhatsApp; o resto é igual. */
export function mensagemDiaria(lista: Item[], c: Contexto): Omit<Mensagem, "to"> {
  // as coleções primeiro (todas, pela ordem da lista) e depois o produto, como na área de membros
  const itens = [...lista.filter((i) => !ehProduto(i)), ...lista.filter(ehProduto)];
  const comProduto = itens.some(ehProduto);
  const subject = `ProvenDrop · ${c.ddmm}: ${quantos(itens)} today`;
  const titulo = `${quantos(itens)} today`;
  const abrir = comProduto ? "Open today's list" : "Open today's collections";
  const botao = { texto: abrir, url: c.appUrl };
  const rodape = `List of ${c.hoje}. Store links and Launch Kits (approved and under observation) are only in your member area, after you sign in. To cancel: “Manage subscription”, in the member area.`;
  const alertas = c.alertas ?? [];
  const text = `${c.hoje} · ${titulo}\n\n${abrir}: ${c.appUrl}\n\n` + itens.map(linhaTextoCompleta).join("\n") +
    (c.click ? `\n\n${LINHA_CLICK}` : "") + (alertas.length ? alertasTexto(alertas) : "") + `\n\n${rodape}`;
  const html = molde(
    titulo,
    `<p style="margin:-8px 0 0;font-size:15px;color:#5B6B66">${esc(c.hoje)}</p>` + botaoHtml(botao, "18px 0 24px") + listaHtml(itens) +
      (c.click ? `<p style="margin:6px 0 0;font-size:15px;color:#5C645E">${esc(LINHA_CLICK)}</p>` : "") +
      (alertas.length ? alertasHtml(alertas) : ""),
    undefined, // um só botão, antes da lista (pedido de 2026-11-11; no fim o Gmail escondia-o)
    rodape,
  );
  return { subject, html, text };
}
