// The free sample e-mail (home page form): ONE fixed collection from a past list.
// Source: feed_dia, list of 12 November 2026, the "Men's winter jackets" collection (Men's fashion, Spain), shown
// only by its product type: never the store name, the collection title, the store link, the kit ZIP or its photos
// (they belong to a third party; decided again on 2026-12-01).
// Every number is the one of that list or of that collection's record: nothing is invented and nothing says the ads
// are still running today. The collection was confirmed on 30 October and was back in the list of 12 November
// because it was still advertising, hence "still running on 12 Nov".
// 2026-12-01 (second design): the value must be seen in ten seconds — title with the score, four large numbers,
// what proved it, three specific reasons, what the Launch Kit had (with a real excerpt of its creative prompt and
// the store link shown as locked), one button to the plans. Tables and inline styles only (Gmail, Outlook).
// To change the sample, change AMOSTRA and the two text sets, keeping the same rule.
import { esc, molde, type Mensagem } from "../_shared/email.ts";

/** The facts of the sample collection (list of 12 November 2026). */
export const AMOSTRA = {
  lista: "12 November 2026",
  tipo: "Men's winter jackets",
  nicho: "Men's fashion",
  mercado: "Spain",
  estado: "Still running on 12 Nov",
  score: "7.51",
  anuncios: "8 Meta ads running",
  dias: "14 days",
  alcance: "334k people in the EU",
  procura: "Validated in 6 of 6 markets checked",
  porque: "Confirmed by our second check on 30 October and still advertising on 12 November. Spain scores 8.1; the US (7.3) and the UK (7.2) come next. Store prices between €37.95 and €119.95.",
};
/** From the creative prompt of this collection's kit (the kit is in English). */
const EXCERTO = "Create premium, photorealistic advertising creatives for [YOUR STORE NAME], an online store selling men's fashion to customers in Spain. Create the creatives one at a time. Each one must look like a professionally art-directed campaign: authentic photography, refined composition, warm natural light and a premium editorial finish…";

export const RODAPE = "We'll send you a few more e-mails about ProvenDrop. Unsubscribe anytime.";
export const RODAPE_PT = "Vamos enviar-te mais alguns e-mails sobre a ProvenDrop. Podes cancelar quando quiseres.";

/** The lowest monthly price of the plans. Must match PRICE_MONTHLY in config.js (amostra.test.ts checks it). */
export const PRECO_MES = "15";

type Textos = {
  lingua: string; assunto: string; titulo: string; intro: string; notaL: string; nota: string;
  kpis: [string, string][]; tabela: [string, string][];
  anunciosT: string; anunciosHtml: string; anunciosTxt: string; anunciosFonte: string;
  porqueT: string; porque: string[];
  kitT: string; kitSub: string; kit: [string, string][]; incluido: string; excertoT: string; cadeado: string;
  botao: string; preco: string; prova: string; extra?: string; rodape: string; cancelar: string;
};

const EN: Textos = {
  lingua: "en", assunto: "Your ProvenDrop sample collection",
  titulo: "Men's winter jackets: still running on 12 Nov",
  intro: "One collection from a past ProvenDrop list (12 November 2026), with the data our members saw that morning. We left out the store's name and link.",
  notaL: "ProvenDrop score", nota: "7.51 / 10",
  kpis: [["8", "Meta ads"], ["14", "days live"], ["334k", "EU reach"], ["6/6", "markets"]],
  tabela: [["Niche", "Men's fashion"]],
  anunciosT: "The ads that proved it",
  anunciosHtml: `<b style="color:#D6F576">8 Meta ads</b> were running for this collection in Spain on 12 November, the oldest for <b style="color:#D6F576">14 days</b>.`,
  anunciosTxt: "8 Meta ads were running for this collection in Spain on 12 November, the oldest for 14 days.",
  anunciosFonte: "Counted in the Meta Ad Library that morning.",
  porqueT: "Why it's working",
  porque: ["Confirmed by our second check on 30 October and still advertising on 12 November.", "Spain scores 8.1. The US (7.3) and the UK (7.2) come next.", "Store prices between €37.95 and €119.95."],
  kitT: "What members got with it", kitSub: "The Launch Kit of this collection:",
  kit: [["8 reference photos", "the products of the collection"], ["Creative prompt", "tailored to the collection"], ["Video prompt", "for your video AI"], ["Collection report", "scores, ads and demand"]],
  incluido: "Included", excertoT: "From the creative prompt of this collection", cadeado: "Members see the store link.",
  botao: "Get today's collections", preco: `Plans from €${PRECO_MES}/month · cancel anytime`, prova: "New collections every morning at 09:00.",
  rodape: RODAPE, cancelar: "Unsubscribe",
};

const PT: Textos = {
  lingua: "pt-PT", assunto: "A tua coleção de exemplo da ProvenDrop",
  titulo: "Casacos de inverno para homem: ainda a anunciar a 12 de novembro",
  intro: "Uma coleção de uma lista anterior da ProvenDrop (12 de novembro de 2026), com os dados que os membros viram nessa manhã. Tirámos o nome e o link da loja.",
  notaL: "Nota ProvenDrop", nota: "7,51 / 10",
  kpis: [["8", "anúncios Meta"], ["14", "dias no ar"], ["334 mil", "alcance na UE"], ["6/6", "mercados"]],
  tabela: [["Nicho", "Moda masculina"]],
  anunciosT: "Os anúncios que o provaram",
  anunciosHtml: `A 12 de novembro esta coleção tinha <b style="color:#D6F576">8 anúncios na Meta</b> a correr em Espanha, o mais antigo há <b style="color:#D6F576">14 dias</b>.`,
  anunciosTxt: "A 12 de novembro esta coleção tinha 8 anúncios na Meta a correr em Espanha, o mais antigo há 14 dias.",
  anunciosFonte: "Contados na Biblioteca de Anúncios da Meta nessa manhã.",
  porqueT: "Porque está a funcionar",
  porque: ["Confirmada pela nossa segunda verificação a 30 de outubro e ainda a anunciar a 12 de novembro.", "Espanha tem nota 8,1. Seguem-se os EUA (7,3) e o Reino Unido (7,2).", "Preços da loja entre 37,95 € e 119,95 €."],
  kitT: "O que os membros receberam com ela", kitSub: "O Launch Kit desta coleção:",
  kit: [["8 fotos de referência", "os produtos da coleção"], ["Prompt para criativos", "feito para a coleção"], ["Prompt de vídeo", "para a tua IA de vídeo"], ["Relatório da coleção", "notas, anúncios e procura"]],
  incluido: "Incluído", excertoT: "Do prompt para criativos desta coleção (os kits estão em inglês)", cadeado: "Os membros veem o link da loja.",
  botao: "Recebe as coleções de hoje", preco: `Planos desde ${PRECO_MES} €/mês · cancela quando quiseres`, prova: "Coleções novas todas as manhãs às 09:00.",
  extra: "A área de membros e os kits estão em inglês.",
  rodape: RODAPE_PT, cancelar: "Cancelar subscrição",
};

/** The same facts in Portuguese. */
export const AMOSTRA_PT: Record<keyof typeof AMOSTRA, string> = {
  lista: "12 de novembro de 2026", tipo: "Casacos de inverno para homem", nicho: "Moda masculina", mercado: "Espanha",
  estado: "Ainda a anunciar a 12 de novembro", score: "7,51", anuncios: "8 anúncios na Meta a correr", dias: "14 dias",
  alcance: "334 mil pessoas na UE", procura: "Validada em 6 de 6 mercados verificados", porque: PT.porque.join(" "),
};

const INK = "#0A1C12", MUT = "#48604F", LINE = "#DCE9D8", DEEP = "#12301F", LIME = "#D6F576", PAGE = "#F1F7EE", GREEN = "#1F6B42";
const tabela = (conteudo: string, estilo = "") => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${estilo ? ` style="${estilo}"` : ""}>${conteudo}</table>`;
const h2 = (t: string) => `<h2 style="margin:26px 0 8px;font-size:18px;line-height:1.3;font-weight:700;color:${INK}">${esc(t)}</h2>`;

function corpo(t: Textos, planos: string): string {
  const kpis = t.kpis.map(([v, l]) =>
    `<td width="25%" style="padding:0 3px" valign="top">${tabela(`<tr><td align="center" style="background:${PAGE};border-radius:12px;padding:14px 4px 12px"><div style="font-size:23px;line-height:1.1;font-weight:700;color:${INK}">${esc(v)}</div><div style="font-size:12px;line-height:1.3;color:${MUT};margin-top:4px">${esc(l)}</div></td></tr>`)}</td>`).join("");
  const ultima = t.tabela.length - 1;
  const linhas = t.tabela.map(([a, b], i) => { const borda = `border-top:1px solid ${LINE};${i === ultima ? `border-bottom:1px solid ${LINE};` : ""}`;
    return `<tr><td style="padding:8px 0;${borda}color:${MUT}">${esc(a)}</td><td align="right" style="padding:8px 0;${borda}font-weight:600">${esc(b)}</td></tr>`; }).join("");
  const porque = t.porque.map((p) => `<tr><td width="22" valign="top" style="color:${GREEN};font-weight:700;padding-bottom:6px">&#10003;</td><td style="padding-bottom:6px">${esc(p)}</td></tr>`).join("");
  const kit = t.kit.map(([a, b]) =>
    `<tr><td style="padding:9px 0;border-top:1px solid ${LINE};font-size:15px;color:${INK}"><b>${esc(a)}</b><span style="color:${MUT}"> · ${esc(b)}</span></td><td align="right" style="padding:9px 0 9px 8px;border-top:1px solid ${LINE};font-size:13px;color:${GREEN};white-space:nowrap">${esc(t.incluido)}</td></tr>`).join("");
  return `${tabela(`<tr><td style="font-size:14px;line-height:1.5;color:${MUT}">${esc(t.intro)}</td></tr>
<tr><td style="padding-top:12px"><span style="display:inline-block;background:${DEEP};color:${LIME};border-radius:999px;padding:6px 13px;font-size:15px;font-weight:700;white-space:nowrap"><span style="font-weight:500;color:#C5D8C9">${esc(t.notaL)}</span>&nbsp; ${esc(t.nota)}</span></td></tr>`)}
${tabela(`<tr>${kpis}</tr>`, "margin-top:16px")}
${tabela(linhas, "margin-top:14px;font-size:15px")}
${h2(t.anunciosT)}
${tabela(`<tr><td style="background:${DEEP};border-radius:12px;padding:14px 16px;color:#F1F7EE;font-size:15px;line-height:1.5">${t.anunciosHtml}<br><span style="color:#C5D8C9;font-size:13px">${esc(t.anunciosFonte)}</span></td></tr>`)}
${h2(t.porqueT)}
${tabela(porque, `font-size:15px;line-height:1.5;color:${INK}`)}
${h2(t.kitT)}
<p style="margin:0 0 10px;font-size:14px;color:${MUT}">${esc(t.kitSub)}</p>
${tabela(kit)}
${tabela(`<tr><td style="background:${PAGE};border-radius:12px;padding:14px 16px"><div style="font-size:12px;font-weight:700;color:${GREEN};margin-bottom:6px">${esc(t.excertoT)}</div><div style="font-size:14px;line-height:1.5;color:#3A5444">${esc(EXCERTO)}</div></td></tr>`, "margin-top:12px")}
${tabela(`<tr><td style="border:1px dashed #B9C9B8;border-radius:12px;padding:12px 16px;font-size:14px;line-height:1.5;color:${MUT}"><span style="font-size:15px">&#128274;</span>&nbsp; <span style="letter-spacing:2px;color:#9BB0A1">&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;.&bull;&bull;&bull;</span><br><b style="color:${INK}">${esc(t.cadeado)}</b></td></tr>`, "margin-top:10px")}
${tabela(`<tr><td align="center" style="padding:28px 0 4px"><a href="${esc(planos)}" style="display:inline-block;background:${LIME};color:${INK};border:1px solid ${DEEP};border-radius:12px;padding:15px 30px;font-size:17px;font-weight:700;text-decoration:none">${esc(t.botao)}</a><p style="margin:12px 0 0;font-size:14px;line-height:1.5;font-weight:600;color:${INK}">${esc(t.preco)}</p><p style="margin:6px 0 0;font-size:14px;line-height:1.5;color:${MUT}">${esc(t.prova)}${t.extra ? `<br>${esc(t.extra)}` : ""}</p></td></tr>`)}`;
}

function mensagem(t: Textos, planos: string, cancelar: string): Omit<Mensagem, "to"> {
  const html = molde(t.titulo, corpo(t, planos), undefined, `${esc(t.rodape)} <a href="${esc(cancelar)}" style="color:#5B6B66">${esc(t.cancelar)}</a>`, t.lingua);
  const text = [
    t.titulo, "", t.intro, "",
    `${t.notaL}: ${t.nota}`, ...t.kpis.map(([v, l]) => `${v} ${l}`), ...t.tabela.map(([a, b]) => `${a}: ${b}`), "",
    `${t.anunciosT}: ${t.anunciosTxt} ${t.anunciosFonte}`, "",
    `${t.porqueT}:`, ...t.porque.map((p) => `- ${p}`), "",
    `${t.kitT}. ${t.kitSub}`, ...t.kit.map(([a, b]) => `- ${a} (${b})`), t.cadeado, "",
    `${t.botao}: ${planos}`, t.preco, t.prova, ...(t.extra ? [t.extra] : []), "",
    t.rodape, `${t.cancelar}: ${cancelar}`,
  ].join("\n");
  return { subject: t.assunto, html, text };
}

/** Subject, HTML and text of the sample e-mail. `planos`: the plans on the home page; `cancelar`: the unsubscribe page. */
export function moldeAmostra(planos: string, cancelar: string): Omit<Mensagem, "to"> { return mensagem(EN, planos, cancelar); }

/** The sample e-mail in PT-PT ("tu"). `planos`: the plans on /pt/; `cancelar`: the unsubscribe page (in Portuguese). */
export function moldeAmostraPt(planos: string, cancelar: string): Omit<Mensagem, "to"> { return mensagem(PT, planos, cancelar); }
