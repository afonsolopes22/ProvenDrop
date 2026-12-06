// loja-logo · Vai buscar o logo das lojas do Store research que ainda não têm um (2026-12-06).
//
//   POST { "limite": 10 }   (só com uma chave de serviço em Authorization: Bearer …; ver podeEscrever)
//     → 200 { ok, tentadas, novos, restantes }   restantes = lojas ainda por tentar nesta semana
//       (cada chamada trabalha no máximo ~30 s; quem chama repete enquanto houver restantes e tentadas > 0)
//     → 200 { ok: false, erro: "interno" } num erro nosso (200 de propósito: a rotina repete os 5xx durante minutos)
//     → 401 sem a chave certa · 405 outro método
//
// Chamada pela rotina no fim de `publicar_plataforma.py --lojas` (a rotina corre na cloud e não chega aos sites das
// lojas; esta função chega). Para cada loja sem lojas.logo_url, ainda não tentada ou tentada há mais de 7 dias
// (lojas.logo_tentado_em, migração 0033): lê a página inicial e procura, por esta ordem, apple-touch-icon, o
// rel=icon maior, /apple-touch-icon.png, /favicon.ico e, antes de desistir, og:image / twitter:image. Só PNG, JPEG,
// WebP ou ICO, reconhecidos pelos bytes: SVG nunca é guardado. Uma imagem grande é reduzida pelo Storage (160 px) e
// só a versão pequena fica em fotos/lojas/<domínio>-<token>.<ext> (bucket público "fotos"); a área de membros só
// aceita endereços desse bucket. Regras em regras.ts e logo.ts (testadas).
// Só https para nomes públicos (nunca IPs nem redes internas); cada redirecionamento é verificado antes de ser
// seguido (rede.ts). WebP/PNG pequenos ficam como vêm; JPEG e imagens grandes são convertidos; um ICO fica como vem.
// Sem dados pessoais. Nunca falha a rotina: uma loja que não responde fica só com a inicial do domínio.
//
// Deploy:  supabase functions deploy loja-logo --no-verify-jwt
// Segredos: nenhum além de SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (injetados).

import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { semSegredos } from "../_shared/log.ts";
import { logoDaLoja, type Meios } from "./logo.ts";
import { ler } from "./rede.ts";
import { dominioValido, limiteValido, mesmoSegredo, tentarAntesDe, urlPublica, urlReduzida } from "./regras.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const CHAVE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const admin = createClient(SUPABASE_URL, CHAVE, { auth: { persistSession: false, autoRefreshToken: false } });
const TEMPO_TOTAL = 30_000;     // ms: depois disto não se começa outra loja nem outro pedido. A rotina espera 60 s pela
                                // resposta: 30 s + um pedido em curso (8 s) + uma redução (10 s) + gravações ficam abaixo disso.
const EM_PARALELO = 4;
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

let inicio = 0;
const foraDeTempo = () => Date.now() - inicio > TEMPO_TOTAL;
const meios: Meios = {
  ler: (url, max, cortar) => foraDeTempo() ? Promise.resolve(null) : ler(url, max, cortar),
  guardar: async (caminho, bytes, tipo) => {
    const r = await admin.storage.from("fotos").upload(caminho, bytes, { contentType: tipo, upsert: true, cacheControl: "604800" });
    if (r.error) throw new Error("storage: " + r.error.message);
  },
  reduzir: async (caminho) => {
    try {
      const r = await fetch(urlReduzida(SUPABASE_URL, caminho), { signal: AbortSignal.timeout(10_000), headers: { "Accept": "image/webp,image/*" } });
      return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
    } catch { return null; }
  },
  apagar: async (caminho) => { await admin.storage.from("fotos").remove([caminho]); },
  token: () => Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, "0")).join(""),
};

const porTentar = (antes: string) => admin.from("lojas").select("dominio", { count: "exact" }).is("logo_url", null).or(`logo_tentado_em.is.null,logo_tentado_em.lt.${antes}`);

/** A chave de quem chama é de serviço? O projeto tem mais de uma chave de serviço válida (a antiga, em JWT, que a
 *  rotina usa, e a que o Supabase injeta aqui), por isso comparar com SUPABASE_SERVICE_ROLE_KEY não chega (ensaio de
 *  2026-12-06: 401 com a chave certa). Prova: com essa chave, uma escrita em public.lojas que não toca em nenhuma linha
 *  (domínio impossível). Só a service role escreve nessa tabela (0032): anon e membros recebem 401/403. */
async function podeEscrever(chave: string): Promise<boolean> {
  if (chave.length < 20 || chave.length > 4000) return false;
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/lojas?dominio=eq.nenhuma-loja`, { method: "PATCH", signal: AbortSignal.timeout(5_000),
      headers: { "apikey": chave, "Authorization": `Bearer ${chave}`, "Content-Type": "application/json", "Prefer": "return=minimal" }, body: JSON.stringify({ so_google: false }) });
    await r.body?.cancel().catch(() => {});
    return r.status === 204;
  } catch { return false; }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, erro: "metodo" }, 405);
  const dado = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!(await mesmoSegredo(dado, CHAVE)) && !(await podeEscrever(dado))) return json({ ok: false, erro: "nao_autorizado" }, 401);
  let limite = 10;
  try { limite = limiteValido((await req.json())?.limite); } catch { /* sem corpo: o limite por defeito */ }
  inicio = Date.now();
  const antes = tentarAntesDe(new Date());
  try {
    const q = await porTentar(antes).order("logo_tentado_em", { ascending: true, nullsFirst: true }).order("dominio").limit(limite);
    if (q.error) throw q.error;
    const lojas = (q.data ?? []).map((l) => String(l.dominio));
    let tentadas = 0, novos = 0;
    const uma = async (dominio: string) => {
      if (foraDeTempo()) return;
      let caminho: string | null = null;
      // um domínio estranho não é visitado: fica só marcado como tentado
      try { if (dominioValido(dominio)) caminho = await logoDaLoja(dominio, meios); } catch (e) { console.error("loja-logo:", semSegredos((e as Error).message)); }
      if (!caminho && foraDeTempo() && dominioValido(dominio)) return;   // cortada pelo tempo: não conta como tentativa, fica para a chamada seguinte
      const u = await admin.from("lojas").update({ logo_tentado_em: new Date().toISOString(), ...(caminho ? { logo_url: urlPublica(SUPABASE_URL, caminho) } : {}) }).eq("dominio", dominio);
      if (u.error) { console.error("loja-logo:", semSegredos(u.error.message)); if (caminho) await meios.apagar(caminho).catch(() => {}); return; }
      tentadas++; if (caminho) novos++;
    };
    const fila = [...lojas];
    await Promise.all(Array.from({ length: EM_PARALELO }, async () => { for (let d = fila.shift(); d; d = fila.shift()) await uma(d); }));
    const r = await porTentar(antes).limit(1);
    return json({ ok: true, tentadas, novos, restantes: r.error ? null : (r.count ?? 0) });
  } catch (e) {
    console.error("loja-logo:", semSegredos((e as Error).message ?? String(e)));
    return json({ ok: false, erro: "interno" });
  }
});
