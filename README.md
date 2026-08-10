# paginas

Site estático (GitHub Pages) publicado a partir da pasta `docs/`

Os arquivos `.html` na raiz do repositório (e subpastas como `p/` e `v/`) são o **código-fonte legível**. O build gera uma cópia ofuscada/minificada desses arquivos dentro de `docs/`, que é o que efetivamente fica público no GitHub Pages.

## Versões do visualizador de PDF

Existem duas implementações do visualizador, mantidas lado a lado para comparação de desempenho:

- **`p/`** — versão **moderna**. O código-fonte real vive em `src/p/` como módulos **TypeScript** (ver "Fonte moderna" abaixo) e é compilado/inlinado para `p/index.html`. Usa renderização preguiçosa por página (`IntersectionObserver`), cancelamento de render em zoom/reload e tipos.
- **`legacy/p/index.html`** — versão **vanilla** original (JS inline, renderiza todas as páginas de uma vez). Serve como baseline de comparação.

Ambas passam pelo mesmo pipeline de ofuscação e são publicadas em `docs/`.

## Usando o visualizador de PDF (montando a URL)

O visualizador é uma página estática que recebe **toda a configuração pela query
string**. A URL pública é:

```
https://xid4.github.io/pages/p/
```

### 1. Forma mais simples — só a URL do PDF

Basta passar a URL do PDF no parâmetro `u`:

```
https://xid4.github.io/pages/p/?u=https://exemplo.com/doc.pdf
```

Isso abre o PDF no **modo restrito** (sem download, impressão, menu de contexto
nem atalhos — os padrões de segurança). Busca, links e tela cheia vêm ligados.

### 2. Ajustando opções — parâmetro `p` (JSON)

Para configurar o visualizador (permitir download, tema, página inicial, marca
d'água…), use o parâmetro **`p`**, que é um objeto **JSON** com a URL do PDF na
chave `u` mais as opções desejadas:

```
https://xid4.github.io/pages/p/?p={"u":"https://exemplo.com/doc.pdf","download":true,"theme":"light","page":3}
```

> Ao usar `p`, lembre de fazer *URL-encode* do JSON (os navegadores fazem isso
> automaticamente ao colar; em código use `encodeURIComponent` / `urlencode`).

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
Base64), de modo que a configuração não fique legível na barra de endereços. O
visualizador detecta o formato automaticamente. O padrão recomendado é
`Base64_invertido_JSON`:

```
https://xid4.github.io/pages/p/?p=fWV1cnQ6ImRhb2xud29kIiwi...JzcHR0aCI6InUiew
```

Para **gerar** esse parâmetro (inclusive por código Python), veja
[`ofuscation_params.md`](ofuscation_params.md).

## Fonte moderna (`src/p/`)

É um port TypeScript **fiel** de `legacy/p/index.html` (mesmas features: config via parâmetro `p`, tema, camada de texto, busca, links, download, fullscreen, watermark, rotação, senha, permissões):

- `src/p/main.ts` — bootstrap: wiring do DOM, `applyConfig`, eventos, bloqueios e inicialização.
- `src/p/viewer.ts` — motor de renderização (`PdfViewer`): páginas, navegação, zoom, fit, camadas.
- `src/p/config.ts` — parâmetro `p` (JSON direto/invertido/Base64), `DEFAULTS`, `buildConfig` e o tipo `Config`.
- `src/p/pdf-source.ts` — resolução da URL do PDF (direta / invertida / Base64), funções puras.
- `src/p/render-layers.ts` — camada de texto, links (anotações + URLs no texto) e marca d'água.
- `src/p/search.ts` — `SearchController` (busca, destaque e navegação de ocorrências).
- `src/p/decode.ts` — utilidades de desofuscação (reverse / Base64) compartilhadas.
- `src/p/pdfjs.ts` + `pdfjs-cdn.d.ts` — fachada tipada do pdf.js carregado da CDN (mantido externo no bundle).
- `src/p/index.html` — template com os marcadores `/* __STYLES__ */` e `/* __BUNDLE__ */`.
- `src/p/styles.css` — estilos.

O `scripts/build-p.js` usa **esbuild** para empacotar `src/p/main.ts` (formato ESM, pdf.js externo), minifica o CSS e inlina ambos no template, gerando `p/index.html`. A pasta `src/` é ignorada pelo ofuscador.

> **Nunca edite `p/index.html` à mão** — ele é gerado a partir de `src/p/`. Edite os fontes TypeScript e rode o build.

## Pré-requisitos

- Node.js 18+ e npm

## Instalação

```bash
npm install
```

## Build

```bash
npm run build
```

Isso executa, em ordem, `scripts/build-p.js` (compila `src/p/` → `p/index.html`) e depois `scripts/legacy-obfuscate-html.js`, que:

1. Percorre o repositório procurando todos os arquivos `.html` (ignorando `node_modules`, `.git`, `docs`, `build`, `src`, `scripts`, `.idea`);
2. Ofusca o JavaScript de cada `<script>` inline com [`javascript-obfuscator`](https://github.com/javascript-obfuscator/javascript-obfuscator) (control-flow flattening, dead code injection, string array com criptografia RC4, nomes de identificadores em hexadecimal, self-defending). Scripts externos (`<script src="...">`) são mantidos como estão;
3. Minifica o CSS de cada `<style>` inline com `clean-css`;
4. Minifica o HTML resultante (remove comentários e espaços em branco) com `html-minifier-terser`;
5. Grava o resultado em `docs/`, preservando a mesma estrutura de pastas do arquivo original (ex.: `p/index.html` → `docs/p/index.html`).

Também é possível rodar cada etapa isoladamente:

```bash
npm run build:p        # compila src/p/ -> p/index.html (esbuild)
npm run build:legacy   # ofusca todos os .html -> docs/
npm run typecheck      # checagem de tipos do TypeScript (tsc --noEmit)
```

## Rodando o projeto localmente

O projeto é 100% estático — não há servidor de aplicação. Para testar no
navegador, sirva a pasta gerada por um servidor HTTP simples (abrir o `.html`
direto por `file://` costuma quebrar o carregamento do pdf.js e as URLs).

```bash
npm install       # 1ª vez
npm run build     # gera p/index.html e docs/

# sirva a partir da raiz do repositório (usa a versão de trabalho, não ofuscada):
python3 -m http.server 8000
#   -> visualizador moderno:  http://localhost:8000/p/
#   -> visualizador legado:   http://localhost:8000/legacy/p/

# para testar exatamente o que vai ao ar (versão ofuscada em docs/):
python3 -m http.server 8000 --directory docs
#   -> http://localhost:8000/p/
```

Depois é só montar a URL de teste, por exemplo:

```
http://localhost:8000/p/?u=https://exemplo.com/doc.pdf
```

> Qualquer servidor estático serve (`npx serve`, `php -S`, extensão *Live
> Server* do VS Code etc.). O importante é acessar via `http://`, não `file://`.

## Fluxo de trabalho

1. Edite os arquivos-fonte: para o visualizador moderno, os módulos em `src/p/`; para as demais páginas, o HTML na raiz (`index.html`, `legacy/p/index.html`, `v/index.html`, etc.). **Nunca edite direto dentro de `docs/`** (gerado pelo ofuscador) **nem `p/index.html`** (gerado a partir de `src/p/`).
2. Rode `npm run build`.
3. Confira o resultado em `docs/`.
4. Faça commit das mudanças nos arquivos-fonte **e** no conteúdo gerado em `docs/` (é o que o GitHub Pages publica).

## Ajustando o nível de ofuscação

As opções passadas ao `javascript-obfuscator` ficam em `OBFUSCATOR_OPTIONS`, no topo de `scripts/legacy-obfuscate-html.js`. Para uma ofuscação ainda mais agressiva (à custa de possíveis efeitos colaterais, como travar o DevTools), é possível habilitar `debugProtection` e `disableConsoleOutput` — atualmente desativados para não quebrar a depuração/console do navegador.
