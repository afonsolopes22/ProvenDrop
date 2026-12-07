# Modo demo: vídeos da área de membros

Os vídeos de `assets/home/video/` mostram a área de membros verdadeira (`app.html` + `app.js`) em **modo demo**:
o Playwright responde localmente a todos os pedidos a `*.supabase.co` com as coleções inventadas de
`colecoes-exemplo.json` e as fotos genéricas de `assets/home/s*.webp`. Nunca se liga ao Supabase real, não lê
nenhuma chave e não mostra coleções, lojas ou métricas reais (lojas com domínios `.example`). Analytics e píxeis
são bloqueados. As datas do JSON são relativas a `"hoje"` e são deslocadas para o dia da gravação (Lisboa).

`gravar-videos.js` grava as 4 cenas (`hero`, `kit`, `mercados`, `library`) em computador (1280×800 → 960×600) e em
telemóvel quadrado (420×420 a 2× → 640×640, ficheiros `-m`) e gera `.mp4`, `.webm` e `.webp` (poster).

Gravar de novo (Google Chrome instalado; `npm install playwright-core ffmpeg-static` numa pasta FORA do repositório):

    PLAYWRIGHT_CORE="<pasta>/node_modules/playwright-core" FFMPEG_PATH="<pasta>/node_modules/ffmpeg-static/ffmpeg.exe" node scripts/demo/gravar-videos.js

Opções: `--only hero,kit`, `--size d|m`, `--base <url>`, `--keep`. O script serve o repositório em 127.0.0.1 e pára no fim.
