// Ensaio de ponta a ponta em modo de TESTE do Stripe: a mesma função stripe-webhook, publicada com este nome e a ler
// as chaves de teste (TESTE_STRIPE_SECRET_KEY, TESTE_STRIPE_WEBHOOK_SECRET, TESTE_STRIPE_PRICE_DIRETO/CLICK, definidas
// com scripts/segredos-teste.ps1). Só aceita eventos livemode=false e não tem modos manuais. Escreve na mesma base:
// usar um e-mail só de teste e apagar as linhas no fim. Publicar só durante um ensaio e apagar a seguir:
//   supabase functions deploy stripe-webhook-teste --no-verify-jwt   …   supabase functions delete stripe-webhook-teste
(globalThis as { __PD_ENSAIO?: boolean }).__PD_ENSAIO = true;
await import("../stripe-webhook/index.ts");
