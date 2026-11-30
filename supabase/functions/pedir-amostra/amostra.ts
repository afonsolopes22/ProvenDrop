// The free sample e-mail (home page form, 2026-11-30): ONE fixed collection from a past list.
// Source: feed_dia, list of 12 November 2026, the "Men's winter jackets" collection (Men's fashion, Spain), shown
// only by its product type: never the store name, the collection title, the store link, the kit ZIP or its photos.
// To change the sample, change AMOSTRA (and keep the same rule: product type and numbers only).
import { esc, molde, type Mensagem } from "../_shared/email.ts";

export const AMOSTRA = {
  lista: "12 November 2026",
  tipo: "Men's winter jackets",
  nicho: "Men's fashion",
  mercado: "Spain",
  estado: "Approved · still running",
  score: "7.51",
  anuncios: "8 Meta ads still running",
  dias: "14 days",
  alcance: "334k people in the EU",
  procura: "Validated in 6 of 6 markets checked",
  porque: "Men's winter jackets with 8 Meta ads still running in Spain and 334k people reached in the EU; search demand validated in 6 markets.",
};

const LINHAS: [string, keyof typeof AMOSTRA][] = [
  ["Product type", "tipo"], ["Niche", "nicho"], ["Best market", "mercado"], ["Status", "estado"],
  ["ProvenDrop score", "score"], ["Ads", "anuncios"], ["Running for", "dias"], ["Reach", "alcance"], ["Search demand", "procura"],
];

/** Subject, HTML and text of the sample e-mail. `planos` is the link to the plans on the home page. */
export function moldeAmostra(planos: string): Omit<Mensagem, "to"> {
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
     <p>Members get collections like this every morning at 09:00, with the store link, the Launch Kit (reference photos, a creative prompt and a video prompt) and the full report for each one.</p>`,
    { texto: "See the plans", url: planos },
    "You're receiving this because you asked for a free sample on provendrop.com. This is the only e-mail we send you: no newsletter.",
  );
  const text = [
    `Here is one collection from a past ProvenDrop list (${a.lista}), with the data our members saw that morning. We left out the store's name and link.`,
    "",
    ...LINHAS.map(([rot, k]) => `${rot}: ${k === "score" ? `${a.score} / 10` : a[k]}`),
    "",
    `Why it's working: ${a.porque}`,
    "",
    "Members get collections like this every morning at 09:00, with the store link, the Launch Kit (reference photos, a creative prompt and a video prompt) and the full report for each one.",
    "",
    `See the plans: ${planos}`,
    "",
    "You're receiving this because you asked for a free sample on provendrop.com. This is the only e-mail we send you: no newsletter.",
  ].join("\n");
  return { subject: "Your ProvenDrop sample collection", html, text };
}
