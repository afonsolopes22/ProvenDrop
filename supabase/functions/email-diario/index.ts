// E-mail diário a quem pagou: plano Platform e plano Click validado (2026-12-04; antes só "direto").
// Quem recebe: ../_shared/recebe_email.ts (espelho de public.recebe_email_diario, 0028). O e-mail: mensagem.ts.
//
// Chamada pelo pg_cron a cada hora certa (ver 0001_plataforma.sql). Só envia
// quando a hora em Europe/Lisbon for HORA_ENVIO e ainda não tiver enviado
// nesse dia; assim a mudança de hora não desalinha nada. Envia a lista MAIS
// RECENTE de feed_dia (a rotina publica ao fim da tarde; às 09:00 do dia
// seguinte sai a lista de ontem) e nunca envia a mesma lista duas vezes
// (envios_diarios.feed_dia). O e-mail NÃO leva links das lojas nem dos zips:
// só o resumo e UM botão para a área, logo a seguir ao título (no fim, o Gmail
// escondia-o atrás de "•••" por se repetir de um dia para o outro; desde 2026-11-11
// já não vai lá). A data do dia vai no cabeçalho e no rodapé, para o e-mail nunca ser
// igual ao anterior. O estado segue a regra da área de membros (estado.ts). Cada linha: estado, coleção, nicho,
// mercado, "N Meta + N Google ads", dias, alcance e "kit ready" em todas as
// que têm kit (aprovadas e a observar, desde 2026-11-02). Nunca o nome da
// loja nem o anunciante Google: o título da coleção passa por limparTitulo
// (/titulo.js), que tira a parte que nomeia a loja.
//
// Alertas das coleções guardadas (2026-12-12, migração 0044; alertas.ts): quem tem coleções em Saved com alertas novos
// (colecao_sinais.alertar no último dia da tabela, e só se esse dia for ontem) leva, depois da lista, a secção
// "Alerts on your saved collections": uma linha por alerta (máx. 10), ligada à página da coleção na área de membros.
// Quem não tem alertas recebe o e-mail de sempre, igual para todos. Se a leitura dos alertas falhar (tabela em falta
// incluída), o e-mail sai sem a secção: os alertas nunca travam o envio.
//
// Notificação da app (2026-12-19, 0048): depois do e-mail, a mesma lista vai como notificação a quem a ativou na
// app (../_shared/push.ts). Segredos VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT; sem eles, não envia.
//
// Deploy:  supabase functions deploy email-diario --no-verify-jwt
// Segredos: CRON_SECRET (igual ao valor em public.config), RESEND_API_KEY,
//   EMAIL_FROM, APP_URL, HORA_ENVIO (ex.: "9"). STRIPE_SECRET_KEY (opcional): só para confirmar no Stripe quem está
//   ativo sem periodo_fim guardado; sem a chave, essas pessoas não recebem.
//
// Falha do envio (2026-12-06): se o Resend recusar o envio, sai um alerta para ALERT_EMAIL e o cron volta a tentar nas
// três horas seguintes (10h, 11h, 12h para as 9h), só com a lista que já devia ter saído (regras em estado.ts).
// O mesmo acontece se a função nem chegou a responder à hora certa. O alerta vai pelo mesmo Resend: se a falha for da
// conta inteira (chave, quota), fica só no log.
// Para a repetição nunca enviar a mesma lista duas vezes, o dia fica RESERVADO em envios_diarios antes do envio
// (enviados = -1); se o Resend recusar, a reserva é apagada (e a hora seguinte volta a tentar); se aceitar, passa ao
// número de enviados. Uma reserva que ficou a meio (a função morreu durante o envio) não é reenviada sozinha: não se
// sabe se os e-mails saíram; sai um alerta (enviados = -2 marca o alerta dado) e decide-se à mão com ?forcar=1.
//
// Envio manual:  POST …/email-diario?forcar=1  com x-cron-secret (envia a todos e regista o dia).
// Teste:  POST …/email-diario?teste=1  com x-cron-secret: envia a lista mais recente SÓ para
//   ALERT_EMAIL e não toca em envios_diarios (o envio das 09:00 do dia seguinte não é afetado).

import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { enviarEmails, type Mensagem } from "../_shared/email.ts";
import { cronSecretOk } from "../_shared/auth.ts";
import { semSegredos } from "../_shared/log.ts";
import { confirmadorStripe, destinatariosDoEmailDiario, type LinhaEmail } from "../_shared/recebe_email.ts";
import { dataPorExtenso, listaJaDeviaTerSaido, momentoDeEnvio, proximaTentativa } from "./estado.ts";
import { alertar } from "../_shared/alerta.ts";
import { ehProduto, type Item, mensagemDiaria } from "./mensagem.ts";
import { type Alerta, alertasPorMembro } from "./alertas.ts";
import { enviarPushes, textoPush } from "../_shared/push.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const APP_URL = Deno.env.get("APP_URL") ?? "https://provendrop.com/app.html";
const HORA_ENVIO = Number.parseInt((Deno.env.get("HORA_ENVIO") ?? "-1").split(":")[0], 10);
const ALERT_EMAIL = (Deno.env.get("ALERT_EMAIL") ?? "").trim();

/** envios_diarios.enviados: -1 = dia reservado, envio em curso; -2 = ficou a meio e o alerta já saiu; ≥ 0 = enviado. */
const EM_CURSO = -1, A_MEIO_AVISADO = -2;

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

/** Dia (AAAA-MM-DD) e hora inteira atuais em Europe/Lisbon. */
function agoraLisboa(d = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(d).filter((x) => x.type !== "literal").map((x) => [x.type, x.value]),
  );
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: Number.parseInt(p.hour, 10), ddmm: `${p.day}/${p.month}` };
}

Deno.serve(async (req) => {
  if (!(await cronSecretOk(req))) return json({ erro: "não autorizado" }, 401); // S5
  const params = new URL(req.url).searchParams;
  const teste = params.get("teste") === "1"; // só para ALERT_EMAIL, sem registo
  const forcar = teste || params.get("forcar") === "1";
  if (teste && !ALERT_EMAIL) return json({ erro: "ALERT_EMAIL em falta: o modo de teste não tem destinatário" }, 400);
  const { dia, hora, ddmm } = agoraLisboa();

  const momento = forcar ? "hora" : momentoDeEnvio(hora, HORA_ENVIO);
  if (momento === "fora") return json({ ok: true, saltado: "fora da hora", hora, hora_envio: HORA_ENVIO });

  const ja = await admin.from("envios_diarios").select("dia,feed_dia,enviados").eq("dia", dia).maybeSingle();
  if (ja.error) return json({ erro: semSegredos(ja.error.message) }, 500);
  if (ja.data && !forcar) {
    // Reserva de uma tentativa anterior que nunca acabou: avisa uma vez e não reenvia (podia duplicar).
    if (ja.data.enviados === EM_CURSO && momento === "repeticao") {
      const marca = await admin.from("envios_diarios").update({ enviados: A_MEIO_AVISADO }).eq("dia", dia).eq("enviados", EM_CURSO).select("dia");
      if (!marca.error && (marca.data?.length ?? 0) > 0) {
        await alertar("E-mail diário ficou a meio", [
          `O envio da lista de ${ja.data.feed_dia ?? "?"} começou e não acabou (a função parou durante o envio).`,
          "Não se sabe se os e-mails saíram: ver em Resend → Emails. Se não saíram: POST …/email-diario?forcar=1 com x-cron-secret.",
        ]);
      }
      return json({ ok: true, saltado: "envio anterior ficou a meio" });
    }
    return json({ ok: true, saltado: "já enviado hoje" });
  }

  // Lista mais recente (nunca de um dia futuro).
  const ult = await admin.from("feed_dia").select("dia").lte("dia", dia).order("dia", { ascending: false }).limit(1).maybeSingle();
  if (ult.error) return json({ erro: semSegredos(ult.error.message) }, 500);
  if (!ult.data) return json({ ok: true, saltado: "sem feed", dia });
  const feedDia = ult.data.dia as string;

  const repetido = await admin.from("envios_diarios").select("dia").eq("feed_dia", feedDia).limit(1); // enviada, ou presa a meio noutro dia (não se reenvia sozinha)
  if (repetido.error) return json({ erro: semSegredos(repetido.error.message) }, 500);
  if ((repetido.data?.length ?? 0) > 0 && !forcar) return json({ ok: true, saltado: "lista já enviada", feed_dia: feedDia });

  // Hora de repetição: só a lista que já existia à hora de envio (de um dia anterior) e não saiu.
  if (momento === "repeticao" && !listaJaDeviaTerSaido(feedDia, dia)) return json({ ok: true, saltado: "lista de hoje: sai amanhã", feed_dia: feedDia });

  // tipo (0051): 'colecao' | 'produto'. Enquanto a coluna não existir (42703), a lista lê-se sem ela e sai como sempre.
  const COLS = "ordem,nicho,colecao,mercado_destaque,paises_ads,estado,alcance_eu,anuncios_ativos,anuncios_meta,anuncios_google,dias_ativo,data_inicio,zip_url,zip_path,kit_pronto,veredito,loja,link_colecao,porque_funciona";
  const lerLista = (cols: string) => admin.from("feed_dia").select(cols).eq("dia", feedDia)
    .not("retirada", "is", true) // linhas retiradas depois de enviadas (0007): fora do e-mail, como na área de membros
    .order("ordem");
  let feed = await lerLista(COLS + ",tipo");
  if (feed.error && (feed.error.code === "42703" || /tipo/.test(feed.error.message ?? ""))) feed = await lerLista(COLS);
  if (feed.error) return json({ erro: semSegredos(feed.error.message) }, 500);
  const itens = (feed.data ?? []) as unknown as Item[];
  if (!itens.length) return json({ ok: true, saltado: "feed vazio", feed_dia: feedDia });

  // Quem recebe (../_shared/recebe_email.ts): quem pagou e ainda está dentro do período pago, no plano Platform
  // ou no plano Click validado. Em atraso, teste grátis, Click pendente/recusado, bloqueados e contas de teste: não.
  // Só quem já tem login (o e-mail leva à área de membros). A regra corre aqui, em código, sobre estas linhas.
  const subs = await admin.from("subscritores")
    .select("user_id,email,origem,estado,estado_click,bloqueado_em,is_test,periodo_fim,acesso_fim,stripe_subscription_id")
    .in("origem", ["direto", "click"]).in("estado", ["ativo", "cancelado"])
    .is("bloqueado_em", null).not("user_id", "is", null)
    .eq("is_test", false);  // contas de teste (0026): nunca recebem o e-mail diário
  if (subs.error) return json({ erro: semSegredos(subs.error.message) }, 500);
  const recebem = teste ? [] : await destinatariosDoEmailDiario(
    (subs.data ?? []) as (LinhaEmail & { user_id?: string | null })[], Date.now(), confirmadorStripe(Deno.env.get("STRIPE_SECRET_KEY")),
  );

  // Alertas das coleções guardadas (alertas.ts), por membro. Antes de reservar o dia, e sem nunca travar o envio:
  // qualquer erro aqui (a tabela ainda não existe, a base falhou) é "sem alertas".
  let alertas = new Map<string, Alerta[]>();
  if (recebem.length) {
    try {
      alertas = await alertasPorMembro(admin, dia, APP_URL);
    } catch (e) {
      console.error(`email-diario: alertas das coleções guardadas por ler (o e-mail sai sem a secção): ${semSegredos((e as Error).message).slice(0, 200)}`);
      alertas = new Map();
    }
  }
  const alertasDe = (s: { user_id?: string | null }) => (s.user_id ? alertas.get(s.user_id) : undefined) ?? [];

  const n = itens.length;
  const ctx = { ddmm, hoje: dataPorExtenso(), appUrl: APP_URL }; // hoje: "Tuesday, 10 November" (Europe/Lisbon)
  const paraDireto = mensagemDiaria(itens, { ...ctx, click: false });
  const paraClick = mensagemDiaria(itens, { ...ctx, click: true }); // igual, mais a linha do grupo de WhatsApp no fim
  const mensagens: Mensagem[] = teste
    ? [{ to: ALERT_EMAIL, ...paraDireto }]
    : recebem.map((s) => {
      const meus = alertasDe(s);
      if (meus.length) return { to: s.email, ...mensagemDiaria(itens, { ...ctx, click: s.origem === "click", alertas: meus }) };
      return { to: s.email, ...(s.origem === "click" ? paraClick : paraDireto) };
    });
  const comAlertas = recebem.filter((s) => alertasDe(s).length > 0).length;
  const porOrigem = { direto: recebem.filter((s) => s.origem === "direto").length, click: recebem.filter((s) => s.origem === "click").length };
  // Reserva o dia ANTES de enviar: sem a reserva gravada não sai nenhum e-mail (uma falha da base não pode acabar em
  // quatro envios da mesma lista). 23505 = outra chamada já tem o dia.
  if (!teste) {
    const linha = { dia, feed_dia: feedDia, enviados: EM_CURSO, enviado_em: new Date().toISOString() };
    const reserva = forcar ? await admin.from("envios_diarios").upsert(linha) : await admin.from("envios_diarios").insert(linha);
    if (reserva.error) return reserva.error.code === "23505" ? json({ ok: true, saltado: "já enviado hoje" }) : json({ erro: semSegredos(reserva.error.message) }, 500);
  }
  let enviados = 0;
  try {
    enviados = mensagens.length ? await enviarEmails(mensagens) : 0;
  } catch (e) {
    // Erro do Resend (domínio não verificado, destinatário recusado em modo de teste, chave inválida…):
    // resposta JSON legível, sem a chave, e sem registar o dia como enviado.
    const erro = semSegredos((e as Error).message);
    console.error(`email-diario ${feedDia}: ${erro}`);
    const parciais = (e as Error & { enviados?: number }).enviados ?? 0;
    if (!teste && parciais > 0) {
      // Um lote já tinha saído: repetir mandava a lista duas vezes a essas pessoas. O dia fica fechado; o resto decide-se à mão.
      const reg = await admin.from("envios_diarios").update({ enviados: parciais }).eq("dia", dia);
      if (reg.error) console.error(`email-diario: envio parcial de ${dia} por registar: ${semSegredos(reg.error.message)}`);
      await alertar("E-mail diário saiu só para parte", [
        `A lista de ${feedDia} saiu para ${parciais} de ${mensagens.length} destinatário(s); o lote seguinte falhou.`,
        `Erro do Resend: ${erro.slice(0, 300)}`,
        "Não volta a tentar sozinho (repetiria o e-mail a quem já o recebeu). Ver quem falta em Resend → Emails.",
      ]);
      return json({ erro, feed_dia: feedDia, destinatarios: mensagens.length, enviados: parciais }, 502);
    }
    if (!teste) {
      // Nada saiu: liberta o dia para a hora seguinte voltar a tentar.
      const livre = await admin.from("envios_diarios").delete().eq("dia", dia).eq("enviados", EM_CURSO);
      if (livre.error) console.error(`email-diario: reserva de ${dia} por apagar: ${semSegredos(livre.error.message)}`);
      const seguinte = forcar ? null : proximaTentativa(hora, HORA_ENVIO);
      await alertar("E-mail diário não saiu", [
        `A lista de ${feedDia} não foi enviada às ${String(hora).padStart(2, "0")}h (Lisboa): ${mensagens.length} destinatário(s) à espera.`,
        `Erro do Resend: ${erro.slice(0, 300)}`,
        seguinte !== null
          ? `Volta a tentar sozinho às ${String(seguinte).padStart(2, "0")}h.`
          : "Não há mais tentativas automáticas hoje. Depois de corrigir: POST …/email-diario?forcar=1 com x-cron-secret.",
      ]);
    }
    return json({ erro, feed_dia: feedDia, destinatarios: mensagens.length }, 502);
  }

  if (teste) return json({ ok: true, teste: true, feed_dia: feedDia, colecoes: n, destinatarios: mensagens.length, enviados });

  // O dia já está reservado: mesmo que esta escrita falhe, a lista não volta a sair hoje.
  const reg = await admin.from("envios_diarios").update({ feed_dia: feedDia, enviados, enviado_em: new Date().toISOString() }).eq("dia", dia);
  if (reg.error) return json({ erro: semSegredos(reg.error.message), enviados }, 500);
  // Notificação da app (0048, ../_shared/push.ts): DEPOIS do e-mail e do registo, só a quem recebeu o e-mail. Nunca
  // trava a resposta: um erro aqui fica no log e na resposta, o e-mail já saiu.
  let push: unknown = null;
  try {
    const ids = [...new Set(recebem.map((s) => s.user_id).filter((u): u is string => !!u))];
    push = await enviarPushes(admin, ids, textoPush(n, dia, itens.filter(ehProduto).length));
  } catch (e) { push = { erro: semSegredos((e as Error).message ?? String(e)) }; console.error("push", push); }
  return json({ ok: true, dia, feed_dia: feedDia, colecoes: n, destinatarios: mensagens.length, por_origem: porOrigem, com_alertas: comAlertas, enviados, push });
});
