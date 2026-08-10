# pages

Site estático (GitHub Pages). Tudo é **compilado a partir das fontes** (`src/` e
`legacy/`) para a pasta **`dist/`**, que é o que vai ao ar. O deploy é feito por
GitHub Actions: a cada push na `main`, o CI roda `npm run build` e publica `dist/`.

> `dist/` é **artefato de build** — nunca edite nada lá dentro à mão; o CI
> reconstrói do zero a cada deploy.

## O que é publicado

| URL pública | Arquivo gerado | Fonte |
|---|---|---|
| `…/pages/` | `dist/index.html` | `src/index.html` + `src/main.ts` + `src/styles.css` |
| `…/pages/p/` | `dist/p/index.html` | `src/p/**` (TypeScript) |
| `…/pages/legacy/p/` | `dist/legacy/p/index.html` | `legacy/p/index.html` (ofuscado no build) |

- **`/` — Gerador de Link** — página que monta a URL do visualizador para você:
  cola a URL do PDF, ajusta as opções (com balões de ajuda `[?]`) e copia o link,
  com pré-visualização ao vivo num iframe. É a forma mais fácil de usar o viewer.
- **`/p/` — visualizador moderno** — port **TypeScript** (renderização por página,
  cancelamento de render em zoom/reload, tipos).
- **`/legacy/p/` — visualizador legado** — versão vanilla original, mantida como
  baseline de comparação de desempenho (ver [`performace.md`](performace.md)).

`/p/` e `/legacy/p/` têm as mesmas features; a diferença é a implementação.

## Usando o visualizador de PDF (montando a URL)

> A forma recomendada é usar o **Gerador de Link** em `…/pages/` — ele produz
> exatamente as URLs abaixo. As seções a seguir explicam o formato manual.

O visualizador recebe **toda a configuração pela query string**. A URL pública é:

```
https://xid4.github.io/pages/p/
```

### 1. Forma mais simples — só a URL do PDF

```
https://xid4.github.io/pages/p/?u=https://exemplo.com/doc.pdf
```

Abre o PDF no **modo restrito** (sem download, impressão, menu de contexto nem
atalhos — os padrões de segurança). Busca, links e tela cheia vêm ligados.

### 2. Ajustando opções — parâmetro `p` (JSON)

Para configurar (permitir download, tema, página inicial, marca d'água…), use o
parâmetro **`p`**: um objeto **JSON** com a URL do PDF na chave `u` mais as opções:

```
https://xid4.github.io/pages/p/?p={"u":"https://exemplo.com/doc.pdf","download":true,"theme":"light","page":3}
```

> Ao usar `p`, faça *URL-encode* do JSON (os navegadores fazem isso ao colar; em
> código use `encodeURIComponent` / `urlencode`).

Principais opções (todas opcionais; ver a **lista completa** em
[`pdfjs/parameters.md`](pdfjs/parameters.md)):

| Opção        | Padrão   | Descrição                                      |
|--------------|----------|------------------------------------------------|
| `u`          | —        | URL do PDF (**obrigatória**)                   |
| `download`   | `false`  | Libera o botão de download                     |
| `print`      | `false`  | Libera a impressão                             |
| `search`     | `true`   | Caixa de busca no texto                        |
| `select`     | `false`  | Permite selecionar/copiar texto                |
| `links`      | `true`   | Torna hyperlinks do PDF clicáveis              |
| `fullscreen` | `true`   | Botão de tela cheia                            |
| `theme`      | `dark`   | `dark` ou `light`                              |
| `page`       | `1`      | Página inicial                                 |
| `zoom`       | `auto`   | Escala inicial (número ou palavra-chave)       |
| `watermark`  | —        | Texto de marca d'água sobreposto               |

### 3. URL ofuscada (opcional)

O valor de `p` também pode ser passado **ofuscado** (JSON invertido e/ou em
Base64), para a configuração não ficar legível na barra de endereços. O
visualizador detecta o formato automaticamente. O Gerador de Link oferece a opção
**Base64** direto. Para gerar por código (Python), veja
[`ofuscation_params.md`](ofuscation_params.md).

## Estrutura das fontes

### Gerador de Link (`src/`)

- `src/index.html` — template com os marcadores `/* __STYLES__ */` e `/* __BUNDLE__ */`.
- `src/main.ts` — lógica do gerador (esquema de todos os parâmetros, montagem do
  link, pré-visualização em iframe) em **TypeScript**.
- `src/styles.css` — estilos.

### Visualizador moderno (`src/p/`)

Port TypeScript **fiel** de `legacy/p/index.html` (mesmas features: config via `p`,
tema, camada de texto, busca, links, download, fullscreen, watermark, rotação,
senha, permissões):

- `src/p/main.ts` — bootstrap: wiring do DOM, `applyConfig`, eventos, bloqueios.
- `src/p/viewer.ts` — motor de renderização (`PdfViewer`): páginas, navegação, zoom, fit, camadas.
- `src/p/config.ts` — parâmetro `p` (JSON direto/invertido/Base64), `DEFAULTS`, `buildConfig`, tipo `Config`.
- `src/p/pdf-source.ts` — resolução da URL do PDF (direta / invertida / Base64), funções puras.
- `src/p/render-layers.ts` — camada de texto, links e marca d'água.
- `src/p/search.ts` — `SearchController` (busca, destaque e navegação).
- `src/p/decode.ts` — utilidades de desofuscação (reverse / Base64).
- `src/p/pdfjs.ts` + `pdfjs-cdn.d.ts` — fachada tipada do pdf.js carregado da CDN (externo ao bundle).
- `src/p/index.html` — template; `src/p/styles.css` — estilos.

### Visualizador legado (`legacy/`)

- `legacy/p/index.html` — HTML **legível** (JS/CSS inline). O build ofusca este
  arquivo e grava o resultado em `dist/legacy/p/index.html`.

## Pré-requisitos

- Node.js 18+ e npm

## Build

```bash
npm install     # 1ª vez
npm run build   # gera tudo em dist/
```

O `npm run build` executa, em ordem:

1. `scripts/build-gen.js` — empacota `src/main.ts` (esbuild, ESM), minifica
   `src/styles.css` e inlina ambos em `src/index.html` → **`dist/index.html`**.
2. `scripts/build-p.js` — mesmo processo para `src/p/` (pdf.js externo) →
   **`dist/p/index.html`**.
3. `scripts/legacy-obfuscate-html.js` — percorre `legacy/`, ofusca o JS de cada
   `<script>` inline com [`javascript-obfuscator`](https://github.com/javascript-obfuscator/javascript-obfuscator)
   (control-flow flattening, dead code injection, string array RC4, identificadores
   hex, self-defending), minifica CSS (`clean-css`) e HTML (`html-minifier-terser`),
   e grava em **`dist/legacy/`** preservando a estrutura de pastas.

Etapas isoladas:

```bash
npm run build:gen      # src/ -> dist/index.html
npm run build:p        # src/p/ -> dist/p/index.html
npm run build:legacy   # legacy/ -> dist/legacy/ (ofuscado)
npm run typecheck      # checagem de tipos (tsc --noEmit)
```

## Rodando localmente

O projeto é 100% estático. Sirva a pasta `dist/` por HTTP (abrir `.html` via
`file://` quebra o pdf.js):

```bash
npm run build
python3 -m http.server 8000 --directory dist
#   -> Gerador de Link:        http://localhost:8000/
#   -> visualizador moderno:   http://localhost:8000/p/
#   -> visualizador legado:    http://localhost:8000/legacy/p/
```

Exemplo de URL de teste:

```
http://localhost:8000/p/?u=https://exemplo.com/doc.pdf
```

> Qualquer servidor estático serve (`npx serve`, `php -S`, *Live Server* do VS
> Code etc.). O importante é acessar via `http://`, não `file://`.

## Deploy

Automático via GitHub Actions ([`.github/workflows/pages.yml`](.github/workflows/pages.yml)):
a cada push na `main` (ou disparo manual em *Actions*), o CI faz checkout,
`npm ci`, `npm run build` e publica a pasta `dist/` no GitHub Pages. Você não
precisa buildar nem versionar `dist/` para publicar — basta commitar as fontes.

## Fluxo de trabalho

1. Edite as **fontes**:
   - Gerador de Link → `src/index.html`, `src/main.ts`, `src/styles.css`
   - visualizador moderno → módulos em `src/p/`
   - visualizador legado → `legacy/p/index.html`
2. Rode `npm run build` e confira o resultado servindo `dist/`.
3. Commit das **fontes** e push na `main` — o CI reconstrói e publica.

> **Nunca edite `dist/` à mão** — é gerado pelo build.

## Ajustando o nível de ofuscação

As opções passadas ao `javascript-obfuscator` ficam em `OBFUSCATOR_OPTIONS`, no
topo de `scripts/legacy-obfuscate-html.js`. Para ofuscação mais agressiva (à custa
de efeitos colaterais, como travar o DevTools) é possível habilitar
`debugProtection` e `disableConsoleOutput` — desativados por padrão para não
quebrar a depuração no navegador.
