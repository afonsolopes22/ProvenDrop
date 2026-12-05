// Espelho de public.tem_acesso() (0029), partilhado pelo stripe-webhook e pelos testes do admin-click:
// não bloqueado; direto, ou click com estado_click = 'validado'; ativo ou em teste (0017).
// Desde 2026-12-04 (0029) quem está em_atraso NÃO tem acesso: tem 3 dias para regularizar o pagamento e, até lá, a área
// de membros só mostra o ecrã de pagamento (_shared/atraso.ts). Antes havia 7 dias de tolerância com acesso (M1).
// A validação automática dos clientes Click (0016) não muda esta regra: só escreve 'validado' mais cedo.

export interface LinhaAcesso {
  origem: string | null;
  estado: string | null;
  estado_click: string | null;
  bloqueado_em: string | null;
  em_atraso_desde: string | null;
}

export function temAcesso(s: LinhaAcesso | null | undefined, _agoraMs = Date.now()): boolean {
  if (!s || s.bloqueado_em) return false;
  const porta = s.origem === "direto" || (s.origem === "click" && s.estado_click === "validado");
  if (!porta) return false;
  return s.estado === "ativo" || s.estado === "teste"; // 0017: teste grátis do plano Click
}
