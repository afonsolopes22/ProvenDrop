-- Tema da área de membros (2026-12-05): claro, escuro ou o do sistema.
-- O membro escolhe no topo da área de membros (app.html, tema.js); a escolha fica aqui para o acompanhar em
-- qualquer browser. Por omissão "light": ninguém muda de aspeto sem escolher ("system" segue o sistema operativo).
--
-- O membro já pode alterar nichos, paises e guia_visto na PRÓPRIA linha (0001: grant por coluna + a política
-- "subscritor altera preferencias", user_id = auth.uid()). Acrescenta-se só a coluna tema a essa permissão;
-- tudo o resto continua a ser escrito apenas pelas Edge Functions (service_role).
-- Idempotente. Não depende da 0028.
alter table public.subscritores add column if not exists tema text not null default 'light';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'subscritores_tema_check' and conrelid = 'public.subscritores'::regclass) then
    alter table public.subscritores add constraint subscritores_tema_check check (tema in ('light', 'dark', 'system'));
  end if;
end $$;

comment on column public.subscritores.tema is 'Tema da área de membros escolhido pelo membro: light (omissão), dark ou system (segue o sistema).';

grant update (tema) on table public.subscritores to authenticated;
