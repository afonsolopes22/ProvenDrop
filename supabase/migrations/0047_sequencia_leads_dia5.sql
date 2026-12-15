-- 0047 · Sequência de leads: e-mail novo ao dia 5 (2026-12-14).
--
-- "Know when to launch, and when to stop" (sinais, picos e alertas), entre o dia 4 e o dia 7. Textos em
-- docs/emails-leads.md; envia a função sequencia-leads (a mesma do 0023, mesma hora, mesmo limite diário).
-- A coluna seq_dia5_em guarda quando saiu, como as dos dias 2, 4 e 7: cada e-mail sai no máximo uma vez por pessoa.
-- Quem já recebeu o dia 7 ("o último e-mail desta série") não recebe o dia 5.
--
-- ORDEM: aplicar esta migração ANTES de publicar a versão nova da função. A função lê leads.seq_dia5_em; sem a
-- coluna, a leitura falha e nesse dia não sai nenhum e-mail da sequência. A versão antiga da função não é afetada
-- pela coluna nova.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0047_sequencia_leads_dia5.sql
-- Idempotente. Reverter (depois de voltar à versão anterior da função):
--   alter table public.leads drop column seq_dia5_em;

alter table public.leads add column if not exists seq_dia5_em timestamptz;
