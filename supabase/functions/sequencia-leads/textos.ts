// The four follow-up e-mails for free-sample leads (days 2, 4, 5 and 7), English and PT-PT ("tu").
// Approved copy: docs/emails-leads.md (2026-11-30; day 5 and the day-7 list approved on 2026-12-13). Facts only from the site: the kit and the steps of the welcome
// pages, the time estimates of the home page ("a typical estimate for one niche"), the Platform price, and the
// cancellation rules of the terms (section 4). No invented numbers, customers or testimonials.
import { esc, molde, type Mensagem } from "../_shared/email.ts";

export type Dia = 2 | 4 | 5 | 7;
export type Lingua = "en" | "pt";

interface Texto { assunto: string; titulo: string; corpo: string[]; botao: string; ancora: string }
// corpo: paragraphs; a line starting with "- " is a bullet, "1. " a numbered step, "**x**" bold.

const EN: Record<Dia, Texto> = {
  2: {
    assunto: "From collection to live ad in 1–2 days",
    titulo: "From collection to live ad in 1–2 days",
    corpo: [
      "Your sample collection showed you what to sell. Members also get a Launch Kit with every collection, so the next step takes 1–2 days, not weeks.",
      "**What's in the kit**",
      "- **Reference photos** of the products (folder 1 - Creatives), to find the same items with your supplier.",
      "- **A creative prompt** written for that collection (Creative prompt.txt): paste it into ChatGPT or your image AI with the photos and generate as many ad creatives as you want.",
      "- **A video prompt** (2 - Video prompt.txt): paste it into your video AI with one of the photos. No video comes in the kit: you generate it.",
      "- **The collection report** (Collection report.md): ads, reach, markets and demand, so you know where to launch first.",
      "**From the list to your ad**",
      "1. Pick an approved collection in your niche. The country next to it is where it performs: start there.",
      "1. Find the products with your supplier, using the reference photos.",
      "1. Generate your creatives and your video with the two prompts.",
      "1. Launch in the market the report points to.",
      "One rule: the photos are references only. Never publish them in your ads.",
    ],
    botao: "See the Launch Kit", ancora: "kit",
  },
  4: {
    assunto: "About 4 hours of research, every morning",
    titulo: "About 4 hours of research, every morning",
    corpo: [
      "Finding a collection that sells is mostly research. Here is what it takes by hand, for one niche, by our own estimate:",
      "- Scroll the Meta Ad Library in eight countries: 1h 30m",
      "- Check the same stores on Google Ads and Shopping: 45m",
      "- Compare search demand market by market: 30m",
      "- Rule out brands and one-week tests: 30m",
      "- Check again the next day: 30m",
      "- Pick photos and write the creative brief: 30m",
      "**About 4h 15m, every morning.**",
      "With ProvenDrop, all of that is done before 09:00. You open the list, pick a collection and download the kit: about 2 minutes.",
      "Every collection has passed the same checks: ads still running, demand compared across markets, brands left out, and a second check 24 hours later before it counts as approved.",
    ],
    botao: "See plans & prices", ancora: "plans",
  },
  5: {
    assunto: "Know when to launch, and when to stop",
    titulo: "Know when to launch, and when to stop",
    corpo: [
      "Finding a collection is half the work. The other half is timing.",
      "Every collection in your member area now shows:",
      "- 📅 when its season peaks in each market, so you launch before the peak, not after it",
      "- 🔻 when its ads start dropping fast, so you stop in time",
      "- 🧭 how many stores already sell the same kind of product in its best market",
      "Save a collection and you get an alert in your morning e-mail when something changes.",
    ],
    botao: "See how it works", ancora: "plans",
  },
  7: {
    assunto: "Last e-mail: your plan and its real price",
    titulo: "Your plan and its real price",
    corpo: [
      "This is the last e-mail in this series.",
      "If the sample was useful, this is what you get every morning at 09:00 with **ProvenDrop Platform**:",
      "- Up to one new validated collection and one product a day, in your inbox and your member area",
      "- Single products with Low / Mid / High budget labels",
      "- A Launch Kit with every collection and with the product of the day, and signals and alerts on the collections you save",
      "**The price:** €40 the first month (it includes the €25 joining fee), then €15 a month. That's €0.50 a day after the first month.",
      "There is no minimum term: cancel anytime from \"Manage subscription\" in your member area, and you keep access until the end of the month you've paid for. Payment is handled securely by Stripe.",
    ],
    botao: "See plans & prices", ancora: "plans",
  },
};

const PT: Record<Dia, Texto> = {
  2: {
    assunto: "Da coleção ao anúncio no ar, em 1–2 dias",
    titulo: "Da coleção ao anúncio no ar, em 1–2 dias",
    corpo: [
      "A coleção de exemplo mostrou-te o que vender. Os membros recebem também um Launch Kit com cada coleção, para o passo seguinte levar 1–2 dias, não semanas.",
      "**O que vem no kit**",
      "- **Fotos de referência** dos produtos (pasta 1 - Creatives), para encontrares os mesmos artigos no teu fornecedor.",
      "- **Um prompt para criativos** feito para essa coleção (Creative prompt.txt): cola-o no ChatGPT ou na tua IA de imagem, com as fotos, e gera os criativos que quiseres.",
      "- **Um prompt de vídeo** (2 - Video prompt.txt): cola-o na tua IA de vídeo com uma das fotos. O kit não traz vídeos: geras tu o vídeo.",
      "- **O relatório da coleção** (Collection report.md): anúncios, alcance, mercados e procura, para saberes onde lançar primeiro.",
      "**Da lista ao teu anúncio**",
      "1. Escolhe uma coleção aprovada no teu nicho. O país ao lado é onde está a funcionar: começa por aí.",
      "1. Encontra os produtos no teu fornecedor, com as fotos de referência.",
      "1. Gera os criativos e o vídeo com os dois prompts.",
      "1. Lança no mercado que o relatório indica.",
      "Uma regra: as fotos são só de referência. Nunca as publiques nos teus anúncios.",
      "(Os kits, os prompts e o relatório estão em inglês.)",
    ],
    botao: "Ver o Launch Kit", ancora: "kit",
  },
  4: {
    assunto: "Cerca de 4 horas de pesquisa, todas as manhãs",
    titulo: "Cerca de 4 horas de pesquisa, todas as manhãs",
    corpo: [
      "Encontrar uma coleção que vende é sobretudo pesquisa. Isto é o que leva à mão, para um nicho, pela nossa estimativa:",
      "- Percorrer a Biblioteca de Anúncios da Meta em oito países: 1h 30m",
      "- Ver as mesmas lojas no Google Ads e no Shopping: 45m",
      "- Comparar a procura nas pesquisas, mercado a mercado: 30m",
      "- Excluir marcas e testes de uma semana: 30m",
      "- Voltar a confirmar no dia seguinte: 30m",
      "- Escolher fotos e escrever o briefing dos criativos: 30m",
      "**Cerca de 4h 15m, todas as manhãs.**",
      "Com a ProvenDrop, tudo isso está feito antes das 09:00. Abres a lista, escolhes uma coleção e descarregas o kit: cerca de 2 minutos.",
      "Todas as coleções passaram pelas mesmas verificações: anúncios ainda a correr, procura comparada entre mercados, marcas de fora e uma segunda confirmação 24 horas depois, antes de contar como aprovada.",
    ],
    botao: "Ver planos e preços", ancora: "plans",
  },
  5: {
    assunto: "Fica a saber quando lançar e quando parar",
    titulo: "Fica a saber quando lançar e quando parar",
    corpo: [
      "Encontrar uma coleção é metade do trabalho. A outra metade é o momento certo.",
      "Cada coleção na tua área de membros mostra agora:",
      "- 📅 quando é o pico da época em cada mercado, para lançares antes do pico, não depois",
      "- 🔻 quando os anúncios começam a cair depressa, para parares a tempo",
      "- 🧭 quantas lojas já vendem o mesmo tipo de produto no melhor mercado da coleção",
      "Guarda uma coleção e recebes um alerta no teu e-mail da manhã quando algo mudar.",
    ],
    botao: "Ver como funciona", ancora: "plans",
  },
  7: {
    assunto: "Último e-mail: o teu plano e o preço real",
    titulo: "O teu plano e o preço real",
    corpo: [
      "Este é o último e-mail desta série.",
      "Se a amostra te foi útil, é isto que recebes todas as manhãs às 09:00 com a **ProvenDrop Platform**:",
      "- Até uma coleção e um produto novos e validados por dia, no teu e-mail e na tua área de membros",
      "- Produtos individuais com etiquetas de orçamento Low / Mid / High",
      "- Um Launch Kit em cada coleção e no produto do dia, e sinais e alertas nas coleções que guardares",
      "**O preço:** 40 € no primeiro mês (inclui a taxa de adesão de 25 €), depois 15 € por mês. Ou seja, 0,50 € por dia depois do primeiro mês.",
      "Não há período mínimo: cancelas quando quiseres em \"Manage subscription\", na tua área de membros, e manténs o acesso até ao fim do mês que já pagaste. O pagamento é feito em segurança pela Stripe. A área de membros e os kits estão em inglês.",
    ],
    botao: "Ver planos e preços", ancora: "plans",
  },
};

const RODAPE = { en: "You're getting this because you asked for a free sample on provendrop.com.", pt: "Recebes isto porque pediste uma amostra grátis em provendrop.com." };
const CANCELAR = { en: "Unsubscribe", pt: "Cancelar subscrição" };

/** Inline formatting: **bold** only (everything else escaped). */
function linha(t: string): string {
  return esc(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

function corpoHtml(corpo: string[]): string {
  const out: string[] = [];
  let lista: "ul" | "ol" | null = null;
  const fecha = () => { if (lista) { out.push(`</${lista}>`); lista = null; } };
  for (const p of corpo) {
    const tipo = p.startsWith("- ") ? "ul" : p.startsWith("1. ") ? "ol" : null;
    if (tipo) {
      if (lista !== tipo) { fecha(); out.push(`<${tipo} style="margin:0 0 16px;padding-left:22px">`); lista = tipo; }
      out.push(`<li style="margin:0 0 6px">${linha(p.slice(tipo === "ul" ? 2 : 3))}</li>`);
    } else { fecha(); out.push(`<p style="margin:0 0 14px">${linha(p)}</p>`); }
  }
  fecha();
  return out.join("\n");
}

function corpoTexto(corpo: string[]): string {
  let n = 0;
  return corpo.map((p) => {
    const limpo = p.replace(/\*\*(.+?)\*\*/g, "$1");
    if (p.startsWith("1. ")) return `${++n}. ${limpo.slice(3)}`;
    n = 0;
    return p.startsWith("- ") ? limpo : `\n${limpo}`;
  }).join("\n").trim();
}

/** Link to the plans or the kit on the right page, tagged so PostHog shows which e-mail brought the visit. */
export function destino(site: string, dia: Dia, lingua: Lingua): string {
  const texto = lingua === "pt" ? PT[dia] : EN[dia];
  return `${site}${lingua === "pt" ? "/pt/" : "/"}?utm_source=sample_email&utm_medium=email&utm_campaign=leads_dia${dia}#${texto.ancora}`;
}

/** Subject, HTML and text of one follow-up e-mail. `cancelar`: the unsubscribe page (same token as the sample). */
export function moldeSequencia(dia: Dia, lingua: Lingua, site: string, cancelar: string): Omit<Mensagem, "to"> {
  const t = lingua === "pt" ? PT[dia] : EN[dia];
  const url = destino(site, dia, lingua);
  const html = molde(
    t.titulo,
    corpoHtml(t.corpo),
    { texto: t.botao, url },
    `${esc(RODAPE[lingua])} <a href="${esc(cancelar)}" style="color:#5B6B66">${esc(CANCELAR[lingua])}</a>`,
    lingua === "pt" ? "pt-PT" : "en",
  );
  const text = [corpoTexto(t.corpo), "", `${t.botao}: ${url}`, "", RODAPE[lingua], `${CANCELAR[lingua]}: ${cancelar}`].join("\n");
  return { subject: t.assunto, html, text };
}
