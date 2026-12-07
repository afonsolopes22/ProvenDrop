-- 0041 · Saved: as coleções que cada membro guarda (2026-12-07).
--
-- Os membros querem guardar 2 ou 3 coleções e acompanhar os anúncios nos dias seguintes. As medições diárias já
-- existem (colecao_historico, colecao_terminada; selo.js): aqui fica só a escolha de cada membro. A área de membros
-- mostra-a no separador "Saved", com o selo de tendência, o mini-gráfico e "was X ads, now Y".
--
--   * colecoes_guardadas: uma linha por membro e coleção guardada.
--       link_colecao  o texto EXATAMENTE igual a feed_dia.link_colecao (junta-se por igualdade, como o histórico)
--       guardada_em   quando guardou; é daqui que sai o "was X ads" (a medição desse dia)
--       nota          opcional, privada, até 200 caracteres
--     Único (user_id, link_colecao): guardar duas vezes a mesma coleção não duplica.
--
-- RLS: cada membro só lê, grava e apaga as SUAS linhas, e só com acesso à área de membros: a mesma regra de
-- feed_dia, public.membro_ativo_direto() (= tem_acesso; quem está com o pagamento em atraso não lê nem grava).
-- O membro só escreve link_colecao e nota: o dono da linha é sempre quem pede (default auth.uid()) e a data é a do
-- servidor, por isso ninguém guarda em nome de outro nem escolhe o dia em que guardou.
-- Limite: 50 guardadas por membro (trigger; a mensagem do erro é 'colecoes_guardadas_limite').
-- Sem e-mails nem alertas nesta fase.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0041_colecoes_guardadas.sql
-- Testar:   supabase db query --linked --file supabase/tests/rls_guardadas.sql
-- Idempotente. Não altera nenhuma tabela existente. Reverter: drop table public.colecoes_guardadas;
--                                                             drop function public.colecoes_guardadas_limite();

create table if not exists public.colecoes_guardadas (
  id           bigint generated always as identity primary key,
  user_id      uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  link_colecao text        not null,
  guardada_em  timestamptz not null default now(),
  nota         text,
  constraint colecoes_guardadas_unica unique (user_id, link_colecao),
  constraint colecoes_guardadas_nota  check (nota is null or char_length(nota) <= 200),
  constraint colecoes_guardadas_link  check (char_length(link_colecao) between 1 and 600)
);
comment on table public.colecoes_guardadas is 'Coleções que cada membro guardou para acompanhar (separador Saved). Uma linha por membro e coleção; link_colecao = feed_dia.link_colecao.';
comment on column public.colecoes_guardadas.guardada_em is 'Quando o membro guardou a coleção (hora do servidor; o membro não a escolhe).';
comment on column public.colecoes_guardadas.nota is 'Nota privada do membro, opcional, até 200 caracteres.';

-- Limite de 50 por membro. Corre com as permissões do dono para contar sempre as linhas todas do membro (a RLS de
-- quem pede não entra na conta). O cadeado por membro impede que dois pedidos ao mesmo tempo passem os dois do
-- limite. Uma coleção que já está guardada passa aqui e é recusada a seguir pelo único (ou ignorada por um
-- "on conflict do nothing"): com 50, voltar a guardar a mesma é "já guardada", não "limite".
create or replace function public.colecoes_guardadas_limite() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('colecoes_guardadas:' || new.user_id::text, 0));
  if exists (select 1 from public.colecoes_guardadas g where g.user_id = new.user_id and g.link_colecao = new.link_colecao) then
    return new;
  end if;
  if (select count(*) from public.colecoes_guardadas g where g.user_id = new.user_id) >= 50 then
    raise exception 'colecoes_guardadas_limite' using errcode = 'check_violation',
      detail = 'Cada membro guarda no máximo 50 coleções.';
  end if;
  return new;
end $$;
revoke all on function public.colecoes_guardadas_limite() from public, anon, authenticated;

drop trigger if exists colecoes_guardadas_limite on public.colecoes_guardadas;
create trigger colecoes_guardadas_limite before insert on public.colecoes_guardadas
  for each row execute function public.colecoes_guardadas_limite();

alter table public.colecoes_guardadas enable row level security;

revoke all on table public.colecoes_guardadas from anon, public;
revoke all on table public.colecoes_guardadas from authenticated;
grant select, delete on table public.colecoes_guardadas to authenticated;
grant insert (link_colecao, nota) on table public.colecoes_guardadas to authenticated;
grant update (nota) on table public.colecoes_guardadas to authenticated;
grant all on table public.colecoes_guardadas to service_role;

drop policy if exists "guardadas: o membro le as suas" on public.colecoes_guardadas;
create policy "guardadas: o membro le as suas" on public.colecoes_guardadas
  for select to authenticated
  using (user_id = auth.uid() and public.membro_ativo_direto());

drop policy if exists "guardadas: o membro guarda as suas" on public.colecoes_guardadas;
create policy "guardadas: o membro guarda as suas" on public.colecoes_guardadas
  for insert to authenticated
  with check (user_id = auth.uid() and public.membro_ativo_direto());

drop policy if exists "guardadas: o membro altera as suas" on public.colecoes_guardadas;
create policy "guardadas: o membro altera as suas" on public.colecoes_guardadas
  for update to authenticated
  using (user_id = auth.uid() and public.membro_ativo_direto())
  with check (user_id = auth.uid() and public.membro_ativo_direto());

drop policy if exists "guardadas: o membro apaga as suas" on public.colecoes_guardadas;
create policy "guardadas: o membro apaga as suas" on public.colecoes_guardadas
  for delete to authenticated
  using (user_id = auth.uid() and public.membro_ativo_direto());
