// The free sample e-mail (home page form, 2026-11-30): ONE fixed collection from a past list.
// Source: feed_dia, list of 12 November 2026, the "Men's winter jackets" collection (Men's fashion, Spain), shown
// only by its product type: never the store name, the collection title, the store link, the kit ZIP or its photos.
// The numbers are those of 12 November: nothing says the ads are still running today.
// To change the sample, change AMOSTRA (and keep the same rule: product type and numbers only).
// 2026-11-30: the Launch Kit is reference photos, a creative prompt, a video prompt ("2 - Video prompt.txt") and the
// report; the footer says a few more e-mails may follow and carries the unsubscribe link (pedir-amostra marks
// leads.unsubscribed_em). moldeAmostraPt: the same e-mail in PT-PT ("tu", like the /pt/ page and the Meta ad), sent when
// the request comes from provendrop.com/pt/ (origem "pt").
import { esc, molde, type Mensagem } from "../_shared/email.ts";

export const AMOSTRA = {
  lista: "12 November 2026",
  tipo: "Men's winter jackets",
  nicho: "Men's fashion",
  mercado: "Spain",
  estado: "Approved on 12 Nov",
  score: "7.51",
  anuncios: "8 Meta ads running",
  dias: "14 days",
  alcance: "334k people in the EU",
  procura: "Validated in 6 of 6 markets checked",
  porque: "Men's winter jackets with 8 Meta ads running in Spain and 334k people reached in the EU; search demand validated in 6 markets.",
};

const LINHAS: [string, keyof typeof AMOSTRA][] = [
  ["Product type", "tipo"], ["Niche", "nicho"], ["Best market", "mercado"], ["Status", "estado"],
  ["ProvenDrop score", "score"], ["Ads", "anuncios"], ["Running for", "dias"], ["Reach", "alcance"], ["Search demand", "procura"],
];

export const RODAPE = "We'll send you a few more e-mails about ProvenDrop. Unsubscribe anytime.";
const KIT = "Members get collections like this every morning at 09:00, with the store link and the Launch Kit (reference photos, a creative prompt, a video prompt and the report) for each one.";

/** Subject, HTML and text of the sample e-mail. `planos`: the plans on the home page; `cancelar`: the unsubscribe page. */
export function moldeAmostra(planos: string, cancelar: string): Omit<Mensagem, "to"> {
  const a = AMOSTRA;
  const tabela = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;margin:8px 0 20px;font-size:15px">
${LINHAS.map(([rot, k]) => `<tr><td style="padding:9px 12px 9px 0;border-bottom:1px solid #E2E8E6;color:#5B6B66;white-space:nowrap;vertical-align:top">${esc(rot)}</td><td style="padding:9px 0;border-bottom:1px solid #E2E8E6;font-weight:600">${esc(k === "score" ? `${a.score} / 10` : a[k])}</td></tr>`).join("\n")}
</table>`;
  const html = molde(
    "Your sample collection",
    `<p>Here is one collection from a past ProvenDrop list (${esc(a.lista)}), with the data our members saw that morning. We left out the store's name and link.</p>
     ${tabela}
     <p style="margin:0 0 6px;font-weight:600">Why it's working</p>
     <p style="margin:0 0 20px">${esc(a.porque)}</p>
     <p>${esc(KIT)}</p>`,
    { texto: "See the plans", url: planos },
    `${esc(RODAPE)} <a href="${esc(cancelar)}" style="color:#5B6B66">Unsubscribe</a>`,
  );
  const text = [
    `Here is one collection from a past ProvenDrop list (${a.lista}), with the data our members saw that morning. We left out the store's name and link.`,
    "",
    ...LINHAS.map(([rot, k]) => `${rot}: ${k === "score" ? `${a.score} / 10` : a[k]}`),
    "",
    `Why it's working: ${a.porque}`,
    "",
    KIT,
    "",
    `See the plans: ${planos}`,
    "",
    RODAPE,
    `Unsubscribe: ${cancelar}`,
  ].join("\n");
  return { subject: "Your ProvenDrop sample collection", html, text };
}

// ── Portuguese (PT-PT, "tu") ────────────────────────────────────────────────
export const AMOSTRA_PT: Record<keyof typeof AMOSTRA, string> = {
  lista: "12 de novembro de 2026",
  tipo: "Casacos de inverno para homem",
  nicho: "Moda masculina",
  mercado: "Espanha",
  estado: "Aprovada a 12 de novembro",
  score: "7,51",
  anuncios: "8 anúncios na Meta a correr",
  dias: "14 dias",
  alcance: "334 mil pessoas na UE",
  procura: "Validada em 6 de 6 mercados verificados",
  porque: "Casacos de inverno para homem com 8 anúncios na Meta a correr em Espanha e 334 mil pessoas alcançadas na UE; procura nas pesquisas validada em 6 mercados.",
};
const LINHAS_PT: [string, keyof typeof AMOSTRA][] = [
  ["Tipo de produto", "tipo"], ["Nicho", "nicho"], ["Melhor mercado", "mercado"], ["Estado", "estado"],
  ["Pontuação ProvenDrop", "score"], ["Anúncios", "anuncios"], ["No ar há", "dias"], ["Alcance", "alcance"], ["Procura nas pesquisas", "procura"],
];
export const RODAPE_PT = "Vamos enviar-te mais alguns e-mails sobre a ProvenDrop. Podes cancelar quando quiseres.";
const KIT_PT = "Os membros recebem coleções como esta todas as manhãs às 09:00, com o link da loja e o Launch Kit (fotos de referência, um prompt para criativos, um prompt de vídeo e o relatório) de cada uma. A área de membros e os kits estão em inglês.";
const INTRO_PT = (lista: string) => `Aqui tens uma coleção de uma lista anterior da ProvenDrop (${lista}), com os dados que os membros viram nessa manhã. Tirámos o nome e o link da loja.`;

/** The sample e-mail in PT-PT. `planos`: the plans on /pt/; `cancelar`: the unsubscribe page (in Portuguese). */
export function moldeAmostraPt(planos: string, cancelar: string): Omit<Mensagem, "to"> {
  const a = AMOSTRA_PT;
  const valor = (k: keyof typeof AMOSTRA) => k === "score" ? `${a.score} / 10` : a[k];
  const tabela = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;margin:8px 0 20px;font-size:15px">
${LINHAS_PT.map(([rot, k]) => `<tr><td style="padding:9px 12px 9px 0;border-bottom:1px solid #E2E8E6;color:#5B6B66;white-space:nowrap;vertical-align:top">${esc(rot)}</td><td style="padding:9px 0;border-bottom:1px solid #E2E8E6;font-weight:600">${esc(valor(k))}</td></tr>`).join("\n")}
</table>`;
  const html = molde(
    "A tua coleção de exemplo",
    `<p>${esc(INTRO_PT(a.lista))}</p>
     ${tabela}
     <p style="margin:0 0 6px;font-weight:600">Porque está a funcionar</p>
     <p style="margin:0 0 20px">${esc(a.porque)}</p>
     <p>${esc(KIT_PT)}</p>`,
    { texto: "Ver os planos", url: planos },
    `${esc(RODAPE_PT)} <a href="${esc(cancelar)}" style="color:#5B6B66">Cancelar subscrição</a>`,
    "pt-PT",
  );
  const text = [
    INTRO_PT(a.lista),
    "",
    ...LINHAS_PT.map(([rot, k]) => `${rot}: ${valor(k)}`),
    "",
    `Porque está a funcionar: ${a.porque}`,
    "",
    KIT_PT,
    "",
    `Ver os planos: ${planos}`,
    "",
    RODAPE_PT,
    `Cancelar subscrição: ${cancelar}`,
  ].join("\n");
  return { subject: "A tua coleção de exemplo da ProvenDrop", html, text };
}
