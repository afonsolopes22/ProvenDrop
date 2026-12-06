-- 0033 · Store research: quando foi tentado pela última vez o logo de uma loja (2026-12-06).
--
-- A função loja-logo vai buscar o logo das lojas sem lojas.logo_url. Uma loja cujo site não respondeu ou não tem
-- ícone não é tentada todos os dias: só volta a ser tentada 7 dias depois desta data.
-- Sem valor: ainda não foi tentada pela função (inclui as lojas que ficaram sem logo no 1.º envio de 2026-12-06).
-- Só a service role escreve em public.lojas (0032); os membros continuam a ler com a mesma regra.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0033_loja_logo_tentativa.sql
-- Idempotente. Não altera nenhuma linha existente.

alter table public.lojas add column if not exists logo_tentado_em timestamptz;
comment on column public.lojas.logo_tentado_em is 'Última tentativa da função loja-logo de obter o logo desta loja (com ou sem sucesso). Sem logo_url, só é tentada de novo 7 dias depois.';
