-- 0022 · Contactos: de que página vieram (2026-11-30).
--
-- A landing page em português (provendrop.com/pt/, campanha do Meta só para Portugal) usa o mesmo formulário de
-- amostra grátis da página inicial. leads.origem diz de onde veio o contacto: 'pt' = /pt/, 'en' = página inicial
-- (null nas linhas antigas e quando o e-mail é gravado pela alternativa direta guardar_lead sem origem).
-- Um e-mail repetido mantém a primeira origem.
-- guardar_lead ganha o parâmetro p_origem (opcional, por isso as chamadas antigas continuam a funcionar).
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0022_leads_origem.sql
-- Idempotente. Reverter: ver 0020_leads.sql (função sem p_origem) e alter table public.leads drop column origem;

alter table public.leads add column if not exists origem text;

drop function if exists public.guardar_lead(text, text, text, text, text, text, text);

create or replace function public.guardar_lead(
  p_email text, p_formulario text default null,
  p_utm_source text default null, p_utm_medium text default null, p_utm_campaign text default null,
  p_utm_content text default null, p_utm_term text default null, p_origem text default null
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
  insert into public.leads as l (email, formulario, origem, utm_source, utm_medium, utm_campaign, utm_content, utm_term)
  values (e,
          case when p_formulario in ('hero', 'antes_planos') then p_formulario end,
          case when p_origem in ('en', 'pt') then p_origem end,
          nullif(left(regexp_replace(coalesce(p_utm_source, ''), limpa, '', 'g'), 100), ''),
          nullif(left(regexp_replace(coalesce(p_utm_medium, ''), limpa, '', 'g'), 100), ''),
          nullif(left(regexp_replace(coalesce(p_utm_campaign, ''), limpa, '', 'g'), 150), ''),
          nullif(left(regexp_replace(coalesce(p_utm_content, ''), limpa, '', 'g'), 150), ''),
          nullif(left(regexp_replace(coalesce(p_utm_term, ''), limpa, '', 'g'), 100), ''))
  on conflict (email) do update set ultimo_pedido = now(), pedidos = l.pedidos + 1;
  return true;
end $$;

revoke all on function public.guardar_lead(text, text, text, text, text, text, text, text) from public;
grant execute on function public.guardar_lead(text, text, text, text, text, text, text, text) to anon, authenticated;
