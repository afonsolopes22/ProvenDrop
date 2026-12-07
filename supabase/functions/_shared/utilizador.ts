// Login do membro: cria o utilizador (auth) ou devolve o que já existe.
//
// Os eventos da mesma compra (checkout.session.completed, customer.subscription.created, invoice.paid) chegam ao
// mesmo tempo e cada um tenta criar o mesmo utilizador. Um ganha; os outros recebem um erro que nem sempre diz
// "already registered" (numa corrida o Auth pode responder só "Database error saving new user"). Antes, esse erro
// fazia o evento falhar (500) e ficar à espera de o Stripe o repetir. Agora, perante QUALQUER erro de criação,
// vê-se primeiro se o utilizador já existe: se sim, é esse; só há erro quando não existe mesmo.
// Sem rede: o Auth e a base entram por `deps` (stripe-webhook liga-os; utilizador.test.ts usa memória).

export interface ErroAuth { message: string; code?: string }

export interface DepsUtilizador {
  criar: (email: string) => Promise<{ id: string | null; erro: ErroAuth | null }>;
  /** id do utilizador com este e-mail (função SQL id_utilizador, 0010); null = não existe; undefined = função indisponível. */
  idExistente: (email: string) => Promise<string | null | undefined>;
  /** Último recurso quando o Auth diz que já existe e a função SQL não o encontra: generateLink devolve o utilizador. */
  porLink: (email: string) => Promise<string | null>;
}

export async function garantirUtilizador(deps: DepsUtilizador, email: string, userIdAtual: string | null): Promise<string | null> {
  if (userIdAtual) return userIdAtual;
  const criado = await deps.criar(email);
  if (!criado.erro) return criado.id;
  const id = await deps.idExistente(email);
  if (id) return id;
  const dizQueExiste = /already|exists|registered/i.test(criado.erro.message) || criado.erro.code === "email_exists";
  if (dizQueExiste) return await deps.porLink(email);
  throw criado.erro; // não existe e não se conseguiu criar: erro verdadeiro (o Stripe repete o evento)
}
