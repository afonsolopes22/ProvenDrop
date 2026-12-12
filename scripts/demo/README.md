# Modo demo: vídeos da área de membros

Os vídeos de `assets/home/video/` mostram a área de membros verdadeira (`app.html` + `app.js`) em **modo demo**:
o Playwright responde localmente a todos os pedidos a `*.supabase.co` com os dados inventados de
`colecoes-exemplo.json` (coleções, produtos, lojas, pesquisas do Trending, sinais, winning ads, guardadas) e as
fotos genéricas de `assets/home/s*.webp`. Nunca se liga ao Supabase real, não lê
nenhuma chave e não mostra coleções, lojas ou métricas reais (lojas com domínios `.example`). Analytics e píxeis
são bloqueados. As datas do JSON são relativas a `"hoje"` e são deslocadas para o dia da gravação (Lisboa).

`gravar-videos.js` grava as 5 cenas da vitrine da página inicial (`hero`; e os separadores `today`, `colecao`,
`produtos`, `lojas` = "Today", "Collection page", "Products", "Stores & Trending") em computador (1280×800 → 960×600) e em
telemóvel quadrado (420×420 a 2× → 640×640, ficheiros `-m`) e gera `.mp4`, `.webm` e `.webp` (poster).

Gravar de novo (Google Chrome instalado; `npm install playwright-core ffmpeg-static` numa pasta FORA do repositório):

    PLAYWRIGHT_CORE="<pasta>/node_modules/playwright-core" FFMPEG_PATH="<pasta>/node_modules/ffmpeg-static/ffmpeg.exe" node scripts/demo/gravar-videos.js

Opções: `--only hero,today`, `--size d|m`, `--base <url>`, `--keep`. O script serve o repositório em 127.0.0.1 e pára no fim.

Capturas de todos os ecrãs da app (Today, Collections, página de uma coleção, Products, Stores, página de uma loja,
Trending, Saved), em claro e escuro, sem gravar vídeo: acrescentar `--shots <pasta>` (com `--size m`, a 390 px).

**Quando a área de membros muda** (aba nova, selo novo, ordem do menu): acrescentar os dados inventados ao JSON e a
resposta em `modoDemo`, ajustar a cena e gravar de novo. Cada cena tem uma verificação (`ESPERADO`): se a página não
acabar no estado esperado, ou se a app pedir uma tabela sem resposta de demo, a gravação é recusada. Os cartões
flutuantes do hero (`.chip` em `index.html` e `pt/index.html`) repetem valores desta coleção de exemplo (nota 7.4,
Itália, expansão DE/FR, concorrência baixa com 2 lojas em IT): a cena `hero` recusa-se a gravar se a página da
coleção deixar de os mostrar.
