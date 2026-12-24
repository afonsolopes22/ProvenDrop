# E-mails para quem pede a amostra e não subscreve (dias 2, 4, 5 e 7)

Textos aprovados a 2026-11-30, com duas mudanças: "1–2 days" no dia 2 e a frase do cancelamento do dia 7 confirmada nos termos e na área de membros. A 2026-12-13 foram aprovados o e-mail novo do dia 5 (sinais e alertas) e a lista nova do dia 7. Enviados pela função `sequencia-leads` (ver o fim).
O e-mail do dia 0 é a amostra que já existe (função `pedir-amostra`).

## Resumo da sequência

| | |
|---|---|
| Entrada | o contacto recebeu a amostra (`leads.amostra_enviada_em` preenchido) |
| Objetivo | subscrever o plano ProvenDrop Platform |
| E-mails | 4: dia 2 (Launch Kit), dia 4 (tempo poupado), dia 5 (quando lançar e quando parar), dia 7 (último lembrete com o preço) |
| Contagem dos dias | a partir de `amostra_enviada_em` (dia 2 = 2 dias depois da amostra) |
| Língua | `origem = 'pt'` → PT-PT com "tu", botões para `/pt/`; os outros → inglês, botões para a homepage |
| Saída | cancelou (`unsubscribed_em`), já é membro ou subscreveu entretanto (o e-mail está em `subscritores`), ou nunca recebeu a amostra |
| Repetição | cada e-mail no máximo uma vez por pessoa |
| Rodapé | o mesmo da amostra, com o link "Unsubscribe" / "Cancelar subscrição" e o cancelamento de um clique do Gmail |

**De onde vêm os factos** (nada inventado): o kit e os passos vêm das páginas de boas-vindas (`bem-vindo.html`) e do FAQ. Os tempos vêm da secção "Hours of product research" da homepage, que os apresenta como "a typical estimate for one niche". O preço vem do cartão Platform. Os sinais do dia 5 (pico da época por mercado, anúncios a cair depressa, lojas que vendem o mesmo tipo de produto no melhor mercado) e os alertas das coleções guardadas no e-mail da manhã são os da área de membros (`sinais.js`). Não há números de clientes, testemunhos nem resultados de vendas.

**Prazo do dia 2:** "1–2 days" / "1–2 dias", como nas páginas de boas-vindas ("Launch a collection in 1–2 days").

**Cancelamento (dia 7), confirmado nos termos (secção 4) e na área de membros:** a subscrição é mensal e não tem período mínimo. Cancela-se a qualquer momento em "Manage subscription" (o portal da Stripe, com link na área de membros). Quem cancela mantém o acesso até ao fim do período já pago.

---

## Dia 2: o Launch Kit (da coleção ao anúncio em 1–2 dias)

### EN

**Subject:** From collection to live ad in 1–2 days
**Preview:** What's inside every Launch Kit, and the order to use it in.

> Your sample collection showed you what to sell. Members also get a Launch Kit with every collection, so the next step takes 1–2 days, not weeks.
>
> **What's in the kit**
> - **Reference photos** of the products (folder *1 - Creatives*), to find the same items with your supplier.
> - **A creative prompt** written for that collection (*Creative prompt.txt*): paste it into ChatGPT or your image AI with the photos and generate as many ad creatives as you want.
> - **A video prompt** (*2 - Video prompt.txt*): paste it into your video AI with one of the photos. No video comes in the kit: you generate it.
> - **The collection report** (*Collection report.md*): ads, reach, markets and demand, so you know where to launch first.
>
> **From the list to your ad**
> 1. Pick an approved collection in your niche. The country next to it is where it performs: start there.
> 2. Find the products with your supplier, using the reference photos.
> 3. Generate your creatives and your video with the two prompts.
> 4. Launch in the market the report points to.
>
> One rule: the photos are references only. Never publish them in your ads.

**Button:** See the Launch Kit → `https://provendrop.com/#kit`

### PT-PT (tu)

**Assunto:** Da coleção ao anúncio no ar, em 1–2 dias
**Pré-visualização:** O que vem em cada Launch Kit e a ordem para o usares.

> A coleção de exemplo mostrou-te o que vender. Os membros recebem também um Launch Kit com cada coleção, para o passo seguinte levar 1–2 dias, não semanas.
>
> **O que vem no kit**
> - **Fotos de referência** dos produtos (pasta *1 - Creatives*), para encontrares os mesmos artigos no teu fornecedor.
> - **Um prompt para criativos** feito para essa coleção (*Creative prompt.txt*): cola-o no ChatGPT ou na tua IA de imagem, com as fotos, e gera os criativos que quiseres.
> - **Um prompt de vídeo** (*2 - Video prompt.txt*): cola-o na tua IA de vídeo com uma das fotos. O kit não traz vídeos: geras tu o vídeo.
> - **O relatório da coleção** (*Collection report.md*): anúncios, alcance, mercados e procura, para saberes onde lançar primeiro.
>
> **Da lista ao teu anúncio**
> 1. Escolhe uma coleção aprovada no teu nicho. O país ao lado é onde está a funcionar: começa por aí.
> 2. Encontra os produtos no teu fornecedor, com as fotos de referência.
> 3. Gera os criativos e o vídeo com os dois prompts.
> 4. Lança no mercado que o relatório indica.
>
> Uma regra: as fotos são só de referência. Nunca as publiques nos teus anúncios.
>
> (Os kits, os prompts e o relatório estão em inglês.)

**Botão:** Ver o Launch Kit → `https://provendrop.com/pt/#kit`

---

## Dia 4: o tempo que poupas

### EN

**Subject:** About 4 hours of research, every morning
**Preview:** What finding one collection by hand takes, and what's left for you to do.

> Finding a collection that sells is mostly research. Here is what it takes by hand, for one niche, by our own estimate:
>
> - Scroll the Meta Ad Library in eight countries: 1h 30m
> - Check the same stores on Google Ads and Shopping: 45m
> - Compare search demand market by market: 30m
> - Rule out brands and one-week tests: 30m
> - Check again the next day: 30m
> - Pick photos and write the creative brief: 30m
>
> **About 4h 15m, every morning.**
>
> With ProvenDrop, all of that is done before 09:00. You open the list, pick a collection and download the kit: about 2 minutes.
>
> Every collection has passed the same checks: ads still running, demand compared across markets, brands left out, and a second check 24 hours later before it counts as approved.

**Button:** See plans & prices → `https://provendrop.com/#plans`

### PT-PT (tu)

**Assunto:** Cerca de 4 horas de pesquisa, todas as manhãs
**Pré-visualização:** Quanto custa encontrar uma coleção à mão, e o que fica para ti.

> Encontrar uma coleção que vende é sobretudo pesquisa. Isto é o que leva à mão, para um nicho, pela nossa estimativa:
>
> - Percorrer a Biblioteca de Anúncios da Meta em oito países: 1h 30m
> - Ver as mesmas lojas no Google Ads e no Shopping: 45m
> - Comparar a procura nas pesquisas, mercado a mercado: 30m
> - Excluir marcas e testes de uma semana: 30m
> - Voltar a confirmar no dia seguinte: 30m
> - Escolher fotos e escrever o briefing dos criativos: 30m
>
> **Cerca de 4h 15m, todas as manhãs.**
>
> Com a ProvenDrop, tudo isso está feito antes das 09:00. Abres a lista, escolhes uma coleção e descarregas o kit: cerca de 2 minutos.
>
> Todas as coleções passaram pelas mesmas verificações: anúncios ainda a correr, procura comparada entre mercados, marcas de fora e uma segunda confirmação 24 horas depois, antes de contar como aprovada.

**Botão:** Ver planos e preços → `https://provendrop.com/pt/#plans`

---

## Dia 5: quando lançar e quando parar

### EN

**Subject:** Know when to launch, and when to stop
**Preview:** The signals on every collection, and the alerts in your 09:00 e-mail.

> Finding a collection is half the work. The other half is timing.
>
> Every collection in your member area now shows:
> - 📅 when its season peaks in each market, so you launch before the peak, not after it
> - 🔻 when its ads start dropping fast, so you stop in time
> - 🧭 how many stores already sell the same kind of product in its best market
>
> Save a collection and you get an alert in your morning e-mail when something changes.

**Button:** See how it works → `https://provendrop.com/#plans`

### PT-PT (tu)

**Assunto:** Fica a saber quando lançar e quando parar
**Pré-visualização:** Os sinais em cada coleção e os alertas no teu e-mail das 09:00.

> Encontrar uma coleção é metade do trabalho. A outra metade é o momento certo.
>
> Cada coleção na tua área de membros mostra agora:
> - 📅 quando é o pico da época em cada mercado, para lançares antes do pico, não depois
> - 🔻 quando os anúncios começam a cair depressa, para parares a tempo
> - 🧭 quantas lojas já vendem o mesmo tipo de produto no melhor mercado da coleção
>
> Guarda uma coleção e recebes um alerta no teu e-mail da manhã quando algo mudar.

**Botão:** Ver como funciona → `https://provendrop.com/pt/#plans`

---

## Dia 7: último lembrete, com o preço

### EN

**Subject:** Last e-mail: your plan and its real price
**Preview:** €40 the first month, then €15 a month. Cancel anytime.

> This is the last e-mail in this series.
>
> If the sample was useful, this is what you get every morning at 09:00 with **ProvenDrop Platform**:
> - Up to one new validated collection and one product a day, in your inbox and your member area
> - Single products with Low / Mid / High budget labels
> - A Launch Kit with every collection and with the product of the day, and signals and alerts on the collections you save
>
> **The price:** €40 the first month (it includes the €25 joining fee), then €15 a month. That's €0.50 a day after the first month.
>
> There is no minimum term: cancel anytime from "Manage subscription" in your member area, and you keep access until the end of the month you've paid for. Payment is handled securely by Stripe.

**Button:** See plans & prices → `https://provendrop.com/#plans`

### PT-PT (tu)

**Assunto:** Último e-mail: o teu plano e o preço real
**Pré-visualização:** 40 € no primeiro mês, depois 15 € por mês. Cancela quando quiseres.

> Este é o último e-mail desta série.
>
> Se a amostra te foi útil, é isto que recebes todas as manhãs às 09:00 com a **ProvenDrop Platform**:
> - Até uma coleção e um produto novos e validados por dia, no teu e-mail e na tua área de membros
> - Produtos individuais com etiquetas de orçamento Low / Mid / High
> - Um Launch Kit em cada coleção e no produto do dia, e sinais e alertas nas coleções que guardares
>
> **O preço:** 40 € no primeiro mês (inclui a taxa de adesão de 25 €), depois 15 € por mês. Ou seja, 0,50 € por dia depois do primeiro mês.
>
> Não há período mínimo: cancelas quando quiseres em "Manage subscription", na tua área de membros, e manténs o acesso até ao fim do mês que já pagaste. O pagamento é feito em segurança pela Stripe. A área de membros e os kits estão em inglês.

**Botão:** Ver planos e preços → `https://provendrop.com/pt/#plans`

---

## Rodapé (os 4 e-mails)

**EN:** You're getting this because you asked for a free sample on provendrop.com. **Unsubscribe** *(link to `unsubscribe.html?t=<token>`)*
**PT:** Recebes isto porque pediste uma amostra grátis em provendrop.com. **Cancelar subscrição** *(link to `unsubscribe.html?l=pt&t=<token>`)*

Os 4 e-mails também levam os cabeçalhos `List-Unsubscribe` e `List-Unsubscribe-Post`, como a amostra, para o Gmail mostrar o "Cancelar subscrição" de um clique.

Os links dos botões levam `utm_source=sample_email&utm_medium=email&utm_campaign=leads_dia2|dia4|dia5|dia7`, para saberes na PostHog qual e-mail trouxe a visita.

**Pré-visualização:** as linhas "Preview" / "Pré-visualização" acima são o texto aprovado, mas a função ainda não as envia (o molde dos e-mails não tem pré-cabeçalho): nas caixas de entrada aparece o início do corpo. É assim nos 4 e-mails.

---

## Como funciona

- **Migração:** uma coluna por e-mail em `leads` (`seq_dia2_em`, `seq_dia4_em`, `seq_dia7_em` na 0023; `seq_dia5_em` na 0047), para cada um sair no máximo uma vez. A 0047 tem de ser aplicada antes de publicar a versão da função com o dia 5.
- **Função agendada** (`sequencia-leads`), corrida uma vez por dia pelo `pg_cron`, às **11:00 de Lisboa**, depois do e-mail diário das 09:00. Escolhe quem:
  - recebeu a amostra há 2, 4, 5 ou 7 dias ou mais;
  - não cancelou;
  - não está em `subscritores`;
  - ainda não recebeu esse e-mail.
- **Ordem dos e-mails:** 2 → 4 → 5 → 7. Se alguém ficar para trás, recebe o e-mail seguinte, nunca dois no mesmo dia (quem já recebeu o dia 4 há mais de 7 dias recebe o dia 5 num dia e o dia 7 no dia seguinte).
- **Quem já tinha acabado a sequência:** quem já recebeu o dia 7 ("o último e-mail desta série") antes de existir o dia 5 não recebe o dia 5.
- **Limite do Resend:** o plano grátis permite 100 e-mails por dia e 3.000 por mês, partilhados com o e-mail diário. Hoje há 7 membros ativos, por isso o e-mail diário usa ~7 por dia, mais a amostra (até 60 por hora) e os alertas.
  - A função envia no máximo **50 por dia**. O que sobrar fica para o dia seguinte, a começar pelos mais antigos.
  - Se o Resend responder com limite atingido, para e manda um alerta.

O valor de 50 é uma proposta. Diz-me se o teu plano no Resend é outro.
