-- 0049 · Endurecimento de segurança (2026-12-19), a partir dos avisos de segurança do Supabase.
--
--   1. search_path fixo nas 2 funções que o tinham mutável. Nenhuma usa tabelas sem schema
--      (tem_acesso lê só colunas do parâmetro; tocar_atualizado_em usa só now() e new), por isso '' é seguro.
--   2. push_subscricoes (0048): tirar ao papel anon as permissões por omissão do Supabase. A RLS já tapava tudo
--      (anon não casa nenhuma política), mas sem grant o anon nem chega à tabela: passa de "lista vazia" a 401.
--
-- NÃO se mexe no pg_net (aviso "extension in public"): os 6 jobs do pg_cron chamam net.http_post (e-mail diário,
-- reconciliação, atrasos, sequência de leads, boas-vindas). Mover a extensão partia-os. Fica como está de propósito.
-- A proteção de passwords comprometidas (HaveIBeenPwned) liga-se no painel (Authentication), não por SQL.
--
-- Aplicar:  supabase db query --linked --file supabase/migrations/0049_endurecimento_seguranca.sql

alter function public.tem_acesso(public.subscritores) set search_path = '';
alter function public.tocar_atualizado_em() set search_path = '';

revoke all on public.push_subscricoes from anon;
