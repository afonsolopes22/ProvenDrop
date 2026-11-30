-- 0020 · Contactos da página inicial: "Get a free sample collection by e-mail" (2026-11-30).
--
-- Quem chega pelos anúncios do Meta não tinha como deixar o contacto. O formulário da página inicial (só o e-mail)
-- grava aqui o e-mail, a data e a origem (utm_* do endereço e em que formulário foi: hero ou antes dos planos).
-- A tabela fica fechada (RLS sem políticas: o site não lê nem escreve nela diretamente). A página chama a função
-- guardar_lead(), que valida, normaliza e grava; um e-mail repetido não cria linha nova (fica a primeira origem e
-- conta-se o pedido em "pedidos"). A função devolve true quando o e-mail ficou guardado (novo ou já existente):
-- só então a página dispara o evento Lead do pixel (uma vez por navegador, ver pixel.js).
-- Para ler: select email, criado_em, utm_source, utm_campaign, formulario from public.leads order by criado_em desc;
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0020_leads.sql
-- Idempotente. Reverter: drop function if exists public.guardar_lead(text, text, text, text, text, text, text);
--                        drop table if exists public.leads;

create table if not exists public.leads (
  id            bigint generated always as identity primary key,
  email         text not null unique,
  criado_em     timestamptz not null default now(),
  ultimo_pedido timestamptz not null default now(),
  pedidos       integer not null default 1,
  formulario    text,            -- 'hero' | 'antes_planos'
  utm_source    text,
  utm_medium    text,
  utm_campaign  text,
  utm_content   text,
  utm_term      text,
  amostra_enviada_em timestamptz -- preenchido quando a coleção de amostra for enviada
);
alter table public.leads enable row level security;
revoke all on public.leads from anon, authenticated;

create or replace function public.guardar_lead(
  p_email text, p_formulario text default null,
  p_utm_source text default null, p_utm_medium text default null, p_utm_campaign text default null,
  p_utm_content text default null, p_utm_term text default null
) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare
  e text := lower(trim(coalesce(p_email, '')));
  -- campaign fields: short, printable, never trusted as HTML anywhere
  limpa constant text := '[^A-Za-z0-9 ._:/+()&|-]';
begin
  if length(e) > 254 or e !~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$' then return false; end if;
  -- plain abuse guard: at most 200 new e-mails per hour from the whole site
  if (select count(*) from public.leads where criado_em > now() - interval '1 hour') >= 200
     and not exists (select 1 from public.leads where email = e) then
    return false;
  end if;
  insert into public.leads as l (email, formulario, utm_source, utm_medium, utm_campaign, utm_content, utm_term)
  values (e,
          case when p_formulario in ('hero', 'antes_planos') then p_formulario end,
          nullif(left(regexp_replace(coalesce(p_utm_source, ''), limpa, '', 'g'), 100), ''),
          nullif(left(regexp_replace(coalesce(p_utm_medium, ''), limpa, '', 'g'), 100), ''),
          nullif(left(regexp_replace(coalesce(p_utm_campaign, ''), limpa, '', 'g'), 150), ''),
          nullif(left(regexp_replace(coalesce(p_utm_content, ''), limpa, '', 'g'), 150), ''),
          nullif(left(regexp_replace(coalesce(p_utm_term, ''), limpa, '', 'g'), 100), ''))
  on conflict (email) do update set ultimo_pedido = now(), pedidos = l.pedidos + 1;
  return true;
end $$;

revoke all on function public.guardar_lead(text, text, text, text, text, text, text) from public;
grant execute on function public.guardar_lead(text, text, text, text, text, text, text) to anon, authenticated;
