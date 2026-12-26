# AwaVille — landing page

Página estática (HTML/CSS/JS) com um diorama 3D em Three.js. Não depende de build nem de framework.

## Rodar localmente

Sirva a pasta `website/` por HTTP (os módulos ES e o `fetch` do `config/site.json` não funcionam em `file://`):

```bash
cd website
python3 -m http.server 4173
```

Depois abra `http://localhost:4173`.

## Publicar em hospedagem estática

Faça upload de **todo o conteúdo** da pasta `website/` (mantenha a estrutura). Funciona em GitHub Pages, Netlify, Cloudflare Pages, S3 ou qualquer servidor de arquivos estáticos — só precisa servir os arquivos como estão.

## Atualizar os downloads

Edite `config/site.json`. Um card só fica disponível quando `url`, `version`, `date` e `size_bytes` estiverem preenchidos com valores reais:

```json
{
  "os": "windows",
  "label": "Windows",
  "version": "indev-05112026",
  "date": "2026-11-05",
  "size_bytes": 462687512,
  "url": "https://exemplo.com/awaville-windows.zip"
}
```

`date` no formato `AAAA-MM-DD`. `size_bytes` em bytes (o tamanho legível é calculado na página). Campo vazio/nulo = "Download indisponível". O link de reporte de bugs fica em `bug_report.url`.

## Capturas e marca

- Capturas do jogo em `assets/img/shots/` (JPG de até 1600 px, recortadas das pastas de `awaville_historico_testes/`, sem a faixa do HUD).
- Logo e os dois Awafolks do herói vêm de `assets/arts/menu/` do jogo, convertidos para WebP.
- `website/.gdignore`: o Godot não importa o site (nem o leva para o `.pck` da exportação).

## Diorama 3D

- Cena: `js/diorama.js` (Three.js local em `vendor/three/`). Elenco/posições: `js/cast.json`.
- Modelos: `assets/models/` (GLBs recortados dos assets do jogo). Para regerar após mudar o elenco/objetos: `cd tools && npm install && npm run prepare` (lê os GLBs do jogo, não os modifica).
- Acessibilidade/desempenho: câmera ortográfica isométrica, DPR limitado, render pausado fora da tela/aba oculta, `prefers-reduced-motion` respeitado e fallback para imagem estática (`assets/img/diorama.jpg`) quando WebGL não está disponível. Os downloads funcionam independente do 3D.
