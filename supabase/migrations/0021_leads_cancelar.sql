-- 0021 · Contactos da página inicial: cancelar os e-mails (2026-11-30).
--
-- O e-mail da amostra passa a dizer "We'll send you a few more e-mails about ProvenDrop. Unsubscribe anytime." com um
-- link para cancelar. Cada contacto ganha um token aleatório (token_cancelar, nunca o e-mail no endereço) e a data em
-- que cancelou (unsubscribed_em). O link abre provendrop.com/unsubscribe.html?t=<token>; o botão dessa página (ou o
-- "Unsubscribe" do Gmail, pelo cabeçalho List-Unsubscribe) chama a Edge Function pedir-amostra, que marca a data.
-- Qualquer e-mail futuro para estes contactos tem de saltar quem tem unsubscribed_em preenchido.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0021_leads_cancelar.sql
-- Idempotente. Reverter: alter table public.leads drop column if exists unsubscribed_em, drop column if exists token_cancelar;

alter table public.leads add column if not exists token_cancelar uuid not null default gen_random_uuid();
alter table public.leads add column if not exists unsubscribed_em timestamptz;
create unique index if not exists leads_token_cancelar_key on public.leads (token_cancelar);
