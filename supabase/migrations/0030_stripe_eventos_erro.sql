-- Causa do último erro ao processar um evento do Stripe (2026-12-05).
-- O stripe-webhook escreve aqui a mensagem de erro já limpa (_shared/erro_evento.ts: sem segredos nem dados
-- pessoais, máx. 300 caracteres) quando um evento falha; a reconciliação diária mostra-a ao lado do id no alerta.
-- Não é apagada quando o evento acaba por ser processado: fica como registo do que falhou antes.
alter table public.stripe_eventos add column if not exists erro text;
comment on column public.stripe_eventos.erro is 'Causa do último erro ao processar (limpa, máx. 300). Vazio = nunca falhou.';
