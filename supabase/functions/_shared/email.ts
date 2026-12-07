// Envio de e-mail pela API do Resend (https://resend.com/docs/api-reference).
// Segredos: RESEND_API_KEY, EMAIL_FROM (ex.: "ProvenDrop <noreply@provendrop.pt>"),
// EMAIL_REPLY_TO (opcional). Nunca são escritos nos logs.

export interface Mensagem {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Optional extra headers (e.g. List-Unsubscribe on the free sample e-mail). */
  headers?: Record<string, string>;
}

const API = "https://api.resend.com/emails";

function cabecalhos(): HeadersInit {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) throw new Error("RESEND_API_KEY em falta");
  return { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" };
}

function corpo(m: Mensagem) {
  const from = Deno.env.get("EMAIL_FROM");
  if (!from) throw new Error("EMAIL_FROM em falta");
  const replyTo = Deno.env.get("EMAIL_REPLY_TO");
  return { from, to: [m.to], subject: m.subject, html: m.html, text: m.text, ...(replyTo ? { reply_to: replyTo } : {}), ...(m.headers ? { headers: m.headers } : {}) };
}

async function verificar(r: Response, contexto: string) {
  if (r.ok) return;
  const t = await r.text().catch(() => "");
  throw new Error(`${contexto}: Resend ${r.status} ${t.slice(0, 300)}`);
}

/** Envia uma mensagem. */
export async function enviarEmail(m: Mensagem): Promise<void> {
  const r = await fetch(API, { method: "POST", headers: cabecalhos(), body: JSON.stringify(corpo(m)) });
  await verificar(r, "e-mail"); // B5: sem o endereço do destinatário na mensagem de erro
}

/** Envia várias mensagens, em lotes de 100 (limite do endpoint /emails/batch). Devolve quantas foram aceites.
 *  Se um lote falhar, o erro leva `enviados`: quantas mensagens dos lotes anteriores já tinham sido aceites. */
export async function enviarEmails(ms: Mensagem[]): Promise<number> {
  let enviados = 0;
  try {
    for (let i = 0; i < ms.length; i += 100) {
      const lote = ms.slice(i, i + 100);
      const r = await fetch(`${API}/batch`, { method: "POST", headers: cabecalhos(), body: JSON.stringify(lote.map(corpo)) });
      await verificar(r, `lote ${i / 100 + 1}`);
      enviados += lote.length;
    }
  } catch (e) {
    (e as Error & { enviados?: number }).enviados = enviados;
    throw e;
  }
  return enviados;
}

/** Escapa texto para HTML. */
export function esc(v: unknown): string {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

/** Base pública do site (pasta de APP_URL), para o logo dos e-mails (PNG: os clientes de e-mail não mostram SVG).
 *  O logo é o apple-touch-icon.png da raiz do site (180×180, cores novas, publicado desde 2026-11-10). */
function baseSite(): string {
  const app = Deno.env.get("APP_URL") ?? "https://provendrop.com/app.html";
  return app.replace(/[^/]*$/, "");
}

/** Molde HTML simples e legível em qualquer cliente de e-mail. Logótipo nas cores do site desde 2026-11-10
 *  (PNG apple-touch-icon.png: quadrado #12301F, barras #D4F57A, ponto #3FB06A; "Drop" #1F6B42). Botão como os do site: #12301F com texto #D4F57A. */
/** Botão dos e-mails (verde-escuro com texto lima, como .btn-d no site). `margem` é o margin do parágrafo que o envolve. */
export function botaoHtml(botao: { texto: string; url: string }, margem = "28px 0"): string {
  return `<p style="margin:${margem}"><a href="${esc(botao.url)}" style="display:inline-block;background:#12301F;color:#D4F57A;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px">${esc(botao.texto)}</a></p>`;
}

export function molde(titulo: string, corpoHtml: string, botao?: { texto: string; url: string }, rodape?: string, lingua = "en"): string {
  const b = botao ? botaoHtml(botao) : "";
  return `<!doctype html><html lang="${esc(lingua)}"><body style="margin:0;background:#F4F7F6;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0E1A17">
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px"><tr>
    <td style="padding:0 10px 0 0;vertical-align:middle"><img src="${esc(baseSite())}apple-touch-icon.png" width="36" height="36" alt="" style="display:block;border:0;border-radius:9px"></td>
    <td style="vertical-align:middle;font-weight:800;font-size:19px;letter-spacing:-0.01em"><span style="color:#0B1F1E">Proven</span><span style="color:#1F6B42">Drop</span></td>
  </tr></table>
  <h1 style="font-size:24px;line-height:1.25;margin:0 0 16px;font-weight:700">${esc(titulo)}</h1>
  <div style="font-size:16px;line-height:1.55">${corpoHtml}</div>
  ${b}
  ${rodape ? `<p style="font-size:13px;color:#5B6B66;line-height:1.5;margin-top:32px;border-top:1px solid #E2E8E6;padding-top:16px">${rodape}</p>` : ""}
</div></body></html>`;
}

// ── Moldes do plano Click (admin-click, 2026-11-08) ─────────────────────────
// Devolvem assunto, HTML e texto; o destinatário é posto por quem envia.

/**
 * Boas-vindas a um cliente Click com acesso (validado automaticamente na compra, ou à mão em admin.html): o mesmo molde e o mesmo
 * botão de entrada por token_hash das boas-vindas do webhook, com o remate adaptado (a lista
 * diária chega no grupo de WhatsApp da Click; a área tem tudo isso e mais).
 */
export function moldeBoasVindasClick(link: string, minutos: string): Omit<Mensagem, "to"> {
  const text =
    `Hi! Your ProvenDrop × Click access is active.\n\n` +
    `Sign in to your member area with this link (it is personal and valid for ${minutos} minutes):\n${link}\n\n` +
    `Everything you get in the Click WhatsApp group is here too, plus all past collections, the launch kits and filters.\n\n` +
    `Any question, reply to this e-mail.`;
  const html = molde(
    "Your access is active",
    `<p>Hi! Your ProvenDrop × Click access is active.</p>
     <p>Sign in to your member area with this button (the link is personal and valid for ${esc(minutos)} minutes):</p>`,
    { texto: "Sign in to ProvenDrop", url: link },
    `Everything you get in the Click WhatsApp group is here too, plus all past collections, the launch kits and filters. Any question, reply to this e-mail.`,
  );
  return { subject: "Welcome to ProvenDrop: your access", html, text };
}

/**
 * Cliente Click recusado (a Click não o confirmou como cliente): reembolso total feito,
 * subscrição cancelada; convite para o plano Platform. `texto` é a frase exata do plano
 * (acoes.ts), `url` o site.
 */
export function moldeRecusaClick(assunto: string, texto: string, url: string): Omit<Mensagem, "to"> {
  const html = molde(assunto, `<p>${esc(texto)}</p>`, { texto: "See the ProvenDrop Platform plan", url });
  return { subject: assunto, html, text: `${texto}\n\n${url}` };
}

// ── Teste grátis Click sem cartão (2026-11-16) ──────────────────────────────
// O botão leva à área de membros (`url` = APP_URL?plano=click): depois de entrar, "Start my plan" abre um Checkout do
// Stripe SEM teste (conta-membro, acao assinar_click). Nunca o link público da Click, que tem o teste e não pede cartão:
// a pessoa voltaria a cair num teste repetido e cancelado.

/** O teste de 5 dias acabou sem cartão e o Stripe cancelou a subscrição. */
export function moldeFimTesteClick(url: string, preco: string): Omit<Mensagem, "to"> {
  const assunto = "Your trial has ended - start your plan";
  const text =
    `Hi! Your 5-day ProvenDrop × Click free trial has ended, and no card was added, so your access is paused.\n\n` +
    `Start your plan (€${preco}/month, cancel anytime) to get the daily collections and launch kits back:\n${url}\n\n` +
    `Sign in with this e-mail address and choose "Start my plan". Any question, reply to this e-mail.`;
  const html = molde(
    "Your free trial has ended",
    `<p>Hi! Your 5-day ProvenDrop × Click free trial has ended, and no card was added, so your access is paused.</p>
     <p>Start your plan (€${esc(preco)}/month, cancel anytime) to get the daily collections and launch kits back.</p>`,
    { texto: "Start my plan", url },
    `Sign in with this e-mail address and choose “Start my plan”. Any question, reply to this e-mail.`,
  );
  return { subject: assunto, html, text };
}

/** Compra Click sem cartão de quem já teve o teste (mesmo telefone ou loja): nada cobrado, subscrição cancelada. */
export function moldeTesteUsadoClick(url: string, preco: string): Omit<Mensagem, "to"> {
  const assunto = "You have already had your free trial";
  const text =
    `Hi! The ProvenDrop × Click free trial is one per person, and the phone number or store you used has already had one. ` +
    `Nothing was charged and no subscription was started.\n\n` +
    `To join, start your plan (€${preco}/month, cancel anytime):\n${url}\n\n` +
    `Sign in with this e-mail address and choose "Start my plan". Any question, reply to this e-mail.`;
  const html = molde(
    "You have already had your free trial",
    `<p>Hi! The ProvenDrop × Click free trial is one per person, and the phone number or store you used has already had one. Nothing was charged and no subscription was started.</p>
     <p>To join, start your plan (€${esc(preco)}/month, cancel anytime).</p>`,
    { texto: "Start my plan", url },
    `Sign in with this e-mail address and choose “Start my plan”. Any question, reply to this e-mail.`,
  );
  return { subject: assunto, html, text };
}
