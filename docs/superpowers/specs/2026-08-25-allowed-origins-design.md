# Domínios permitidos para embed do viewer de PDF

## Objetivo

Permitir cadastrar quais domínios (origens-pai) podem carregar o viewer de PDF
(`src/p/`) dentro de um iframe, controlável tanto no **gerador de link**
(`src/index.html` / `src/main.ts`) quanto no parâmetro `p` consumido pelo viewer
(`src/p/config.ts`). A checagem é feita via `document.referrer`.

## Decisões de comportamento

- **Lista vazia = libera tudo.** Sem origens configuradas, qualquer origem pode
  embutir o viewer, inclusive acesso direto. Mantém 100% de compatibilidade com
  os links já gerados. A checagem só entra em ação quando há ao menos um domínio.
- **Acesso direto parametrizável.** Um campo próprio (`directaccess`) controla se
  abrir o viewer sem referrer (nova aba) é permitido quando a lista está
  configurada. Default ligado.
- **Origem do projeto sempre liberada.** `location.origin` (ex.:
  `https://xid4.github.io`) é sempre adicionado implicitamente ao conjunto
  permitido, garantindo que a pré-visualização do gerador e o "Abrir em nova aba"
  na mesma origem nunca quebrem.
- **Normalização de domínio simples.** O usuário digita `meusite.com` ou
  `https://meusite.com`. Entrada sem esquema expande para `https://meusite.com` e
  `http://meusite.com`. Entrada com esquema é usada como origem exata. Caminhos e
  barras finais são descartados. Comparação por origem (protocolo+host+porta).

## Campos novos de configuração

Em `Config` (`src/p/config.ts`):

| Campo          | Tipo       | Default | Significado                                             |
|----------------|------------|---------|--------------------------------------------------------|
| `origins`      | `string[]` | `[]`    | Origens-pai autorizadas a embutir o viewer.            |
| `directaccess` | `boolean`  | `true`  | Permite abrir direto (sem referrer, nova aba).         |

No JSON do parâmetro `p`, `origins` viaja como array:
`{"origins":["meusite.com","www.meusite.com"]}`.

## Arquitetura

### `src/p/origin-guard.ts` (novo módulo)

Módulo pequeno e dedicado, com função pura testável:

```ts
export function normalizeOrigins(entries: string[]): string[]
export function isEmbedAllowed(
  opts: { origins: string[]; directaccess: boolean },
  selfOrigin: string,
  referrer: string,
): boolean
```

Lógica de `isEmbedAllowed`:

1. Se `origins` está vazio → `true` (compatibilidade total).
2. Conjunto permitido = `normalizeOrigins(origins)` + `selfOrigin`.
3. Se não há referrer (acesso direto) → retorna `directaccess`.
4. Se há referrer → `true` quando `new URL(referrer).origin` está no conjunto;
   referrer inválido/ilegível → `false`.

### `src/p/config.ts`

- Adicionar `origins` e `directaccess` à interface `Config` e a `DEFAULTS`.
- Em `buildConfig`, parsear:
  - `origins`: aceitar array de strings (JSON) ou string separada por
    vírgula/quebra de linha; filtrar entradas vazias; manter cru (a normalização
    para origem ocorre no guard). Fallback `[]`.
  - `directaccess`: `toBool(merged.directaccess, true)`.

### `src/p/main.ts`

No início de `start()`, antes de resolver/carregar o PDF:

- `if (!isEmbedAllowed(config, location.origin, document.referrer))` →
  mostra status amigável ("Conteúdo indisponível", detalhe "Origem não
  autorizada"), **não** carrega o PDF e retorna. Evita tela branca e não expõe o
  documento.

### Gerador — `src/main.ts` + `src/index.html`

Novo grupo **"Segurança"** em `GROUPS`:

- `origins` — `type: "text"`, `full: true`, placeholder
  `meusite.com, www.meusite.com`. Vazio = sem restrição.
- `directaccess` — toggle, ligado por padrão.

Ajustes de suporte a array no gerador:

- Estender `ConfigValue` para incluir `string[]`.
- `DEFAULTS.origins = []`, `DEFAULTS.directaccess = true`.
- `setInitial`: campo `origins` inicia vazio (string no input).
- `collect`: para `origins`, dividir o texto do input por vírgula/quebra de
  linha/espaço em `string[]` (entradas vazias removidas).
- `eq`: tratar arrays vazios como iguais; `buildLink` só inclui `origins` no
  payload quando não-vazio (mantém o link enxuto, como os demais defaults).

## Tratamento de erros / bordas

- Referrer ausente → acesso direto, decidido por `directaccess`.
- Referrer malformado → bloqueado (quando a lista está configurada).
- `origins` com entradas inválidas (sem host) → ignoradas na normalização.
- Origem própria nunca é bloqueada.

## Caveat de segurança

`origins` viaja dentro do parâmetro `p` na própria URL e é editável pelo usuário.
Isto barra **embedding casual em sites de terceiros** (spoofar `document.referrer`
num browser normal é difícil), mas **não é proteção absoluta** — alinhado à
filosofia já declarada no código ("barreiras de conveniência, não proteção
absoluta").

## Testes

- `normalizeOrigins`: bare host → https+http; com esquema → exato; remove
  caminho/barra; ignora entradas inválidas.
- `isEmbedAllowed`: lista vazia sempre libera; self-origin sempre liberado;
  acesso direto respeita `directaccess`; referrer na lista libera; fora da lista
  bloqueia; referrer malformado bloqueia.
```
