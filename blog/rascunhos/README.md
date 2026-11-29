# Rascunhos do blog

1. Copia `_exemplo.md` para um ficheiro novo aqui (o nome do ficheiro vira o endereço: `como-validamos.md` → `/blog/como-validamos/`).
2. Preenche `title` e `description` e escreve o texto em Markdown (em inglês, como o resto do site).
3. Corre, na pasta do repositório:

       python scripts/novo_artigo.py blog/rascunhos/como-validamos.md

   Isto cria `blog/como-validamos/index.html` e atualiza `blog/index.html`, `blog/artigos.json` e `sitemap.xml`.
4. Vê a página no servidor local e faz commit e push dos ficheiros gerados.

Os `.md` desta pasta não vão para o repositório (estão no `.gitignore`), por isso os rascunhos por acabar nunca ficam públicos.
Para corrigir um artigo já publicado, edita o `.md` e corre o script outra vez: a data de publicação mantém-se.

Markdown aceite: `## Título`, `### Subtítulo`, parágrafos, `**negrito**`, `*itálico*`, `[link](https://...)`,
`![descrição](/assets/...)`, listas com `-` ou `1.`, citações com `>`, código com `` ` `` ou ```` ``` ````, e `---`.
Os links para outros sites abrem num separador novo.
