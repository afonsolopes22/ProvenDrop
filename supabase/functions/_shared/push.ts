// Notificações da app (web push), 2026-12-19 (Afonso: só a das 09:00). Migração 0048 (push_subscricoes), botão em
// app.js ("Turn on notifications"), sw.js mostra-a e abre /today ao tocar.
//
// Chamado pelo email-diario DEPOIS de o e-mail ter saído e o dia estar registado: nunca trava nem repete o e-mail.
// Vai só para quem recebeu o e-mail (os mesmos user_id). Subscrições mortas (404/410) são apagadas; outros erros
// ficam em ultimo_erro, sem dados pessoais.
//
// Segredos: VAPID_PUBLIC_KEY (igual a config.js), VAPID_PRIVATE_KEY, VAPID_SUBJECT (ex.: "mailto:hello@provendrop.com").
// Sem as chaves não envia nada e devolve { saltado }.
import webpush from "npm:web-push@3.6.7";
import { semSegredos } from "./log.ts";

export type Payload = { title: string; body: string; url: string; tag: string };

/** O texto da notificação das 09:00: o número de coleções da lista, nunca nomes de lojas.
 *  2026-12-23: `produtos` = quantas das n linhas são produtos (feed_dia.tipo); sem produtos o texto é o de sempre. */
export function textoPush(n: number, dataCurta: string, produtos = 0): Payload {
  const col = n - produtos;
  const partes = [col ? `${col} new ${col === 1 ? "collection" : "collections"}` : "", produtos ? `${produtos} new ${produtos === 1 ? "product" : "products"}` : ""].filter(Boolean);
  const c = produtos ? `${partes.join(" and ")} ${n === 1 ? "is" : "are"}` : n === 1 ? "1 new collection is" : `${n} new collections are`;
  return { title: produtos ? "Today's list is ready" : "Today's collections are ready", body: `${c} in ProvenDrop, with the proof for each one. Tap to open.`, url: "/today", tag: "provendrop-" + dataCurta };
}

/** Morta = o serviço de push diz que a subscrição já não existe. */
export const subscricaoMorta = (status: number | undefined) => status === 404 || status === 410;

type Linha = { id: number; endpoint: string; p256dh: string; auth: string };
// deno-lint-ignore no-explicit-any
type Admin = any;

export async function enviarPushes(admin: Admin, userIds: string[], p: Payload): Promise<{ enviados: number; mortas: number; falhas: number } | { saltado: string }> {
  const pub = Deno.env.get("VAPID_PUBLIC_KEY") ?? "", priv = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
  if (!pub || !priv) return { saltado: "sem chaves VAPID" };
  if (!userIds.length) return { enviados: 0, mortas: 0, falhas: 0 };
  webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") ?? "mailto:hello@provendrop.com", pub, priv);
  const linhas: Linha[] = [];
  for (let i = 0; i < userIds.length; i += 200) {
    const r = await admin.from("push_subscricoes").select("id,endpoint,p256dh,auth").in("user_id", userIds.slice(i, i + 200));
    if (r.error) return { saltado: "leitura: " + semSegredos(r.error.message) };
    linhas.push(...(r.data ?? []));
  }
  let enviados = 0, mortas = 0, falhas = 0;
  const corpo = JSON.stringify(p);
  for (const l of linhas) {
    try {
      await webpush.sendNotification({ endpoint: l.endpoint, keys: { p256dh: l.p256dh, auth: l.auth } }, corpo, { TTL: 6 * 3600, urgency: "normal" });
      enviados++;
      await admin.from("push_subscricoes").update({ ultimo_envio: new Date().toISOString(), ultimo_erro: null }).eq("id", l.id);
    } catch (e) {
      const st = (e as { statusCode?: number }).statusCode;
      if (subscricaoMorta(st)) { mortas++; await admin.from("push_subscricoes").delete().eq("id", l.id); }
      else { falhas++; await admin.from("push_subscricoes").update({ ultimo_erro: semSegredos(`${st ?? ""} ${(e as Error).message ?? e}`).slice(0, 200) }).eq("id", l.id); }
    }
  }
  return { enviados, mortas, falhas };
}
