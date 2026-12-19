-- 0048 · Notificações da app (web push) (2026-12-19, Afonso: só a das 09:00).
--
-- push_subscricoes: uma linha por aparelho onde o membro carregou em "Turn on notifications" (app.js). O browser dá
-- o endpoint (o serviço de push da Apple/Google/Mozilla) e as duas chaves da subscrição (p256dh, auth).
-- A função email-diario, logo a seguir ao e-mail das 09:00, envia uma notificação a cada linha cujo user_id está entre
-- os destinatários desse e-mail (mesma regra: ../_shared/recebe_email.ts) e apaga as linhas que o serviço de push dá
-- como mortas (404/410: app desinstalada, permissão retirada).
--
-- RLS: cada membro lê, cria, atualiza e apaga SÓ as suas linhas (auth.uid() = user_id). A service role (email-diario)
-- lê todas e apaga as mortas.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0048_push.sql

create table if not exists public.push_subscricoes (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  endpoint     text not null unique,
  p256dh       text not null,
  auth         text not null,
  aparelho     text,
  criado_em    timestamptz not null default now(),
  ultimo_envio timestamptz,
  ultimo_erro  text
);
create index if not exists push_subscricoes_user on public.push_subscricoes(user_id);

alter table public.push_subscricoes enable row level security;

drop policy if exists push_ler on public.push_subscricoes;
drop policy if exists push_criar on public.push_subscricoes;
drop policy if exists push_mudar on public.push_subscricoes;
drop policy if exists push_apagar on public.push_subscricoes;
create policy push_ler    on public.push_subscricoes for select to authenticated using (user_id = auth.uid());
create policy push_criar  on public.push_subscricoes for insert to authenticated with check (user_id = auth.uid());
create policy push_mudar  on public.push_subscricoes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_apagar on public.push_subscricoes for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.push_subscricoes to authenticated;
