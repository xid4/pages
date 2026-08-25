# Domínios permitidos para embed do viewer — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir cadastrar quais origens-pai podem carregar o viewer de PDF em iframe, configurável no gerador de link e no parâmetro `p`, com checagem via `document.referrer`.

**Architecture:** Um módulo puro `origin-guard.ts` decide o acesso; `config.ts` ganha os campos `origins`/`directaccess`; `p/main.ts` chama o guard antes de carregar o PDF; o gerador (`src/main.ts`) ganha um grupo "Segurança". Testes das funções puras rodam via um runner mínimo baseado em esbuild + `node --test`.

**Tech Stack:** TypeScript (strict), esbuild (bundling), Node built-in test runner (`node:test`), sem novas dependências.

## Global Constraints

- TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax`, `isolatedModules` (ver `tsconfig.json`). Use `import type` para imports somente-tipo.
- Os `DEFAULTS` do gerador (`src/main.ts`) precisam bater exatamente com os `DEFAULTS` do viewer (`src/p/config.ts`).
- Lista `origins` vazia = libera tudo (compatibilidade total). Default `directaccess` = `true`.
- `location.origin` (a origem do projeto) é sempre liberado implicitamente.
- Comparação por origem (protocolo+host+porta). Host puro (`meusite.com`) expande para `https://` e `http://`.
- Requer Node 18+ (para `node --test` e `atob`/`TextDecoder` globais).

---

### Task 1: Módulo de guarda de origem + runner de testes

**Files:**
- Create: `scripts/run-tests.mjs`
- Create: `src/p/origin-guard.ts`
- Test: `src/p/origin-guard.test.ts`
- Modify: `package.json` (adicionar script `test`)
- Modify: `.gitignore` (ignorar dir temporário de testes)

**Interfaces:**
- Consumes: nada (usa apenas `URL` global).
- Produces:
  - `normalizeOrigins(entries: string[]): string[]`
  - `interface EmbedGuardOptions { origins: string[]; directaccess: boolean }`
  - `isEmbedAllowed(opts: EmbedGuardOptions, selfOrigin: string, referrer: string): boolean`

- [ ] **Step 1: Criar o runner de testes**

Create `scripts/run-tests.mjs`:

```js
// Runner mínimo de testes: bundla cada src/**/*.test.ts com esbuild e roda com
// o test runner embutido do Node. Sem dependências além das já presentes.
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const OUT_DIR = ".test-tmp";

function findTests(dir) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...findTests(full));
    else if (entry.name.endsWith(".test.ts")) found.push(full);
  }
  return found;
}

const entryPoints = findTests("src");
if (entryPoints.length === 0) {
  console.log("Nenhum teste encontrado.");
  process.exit(0);
}

rmSync(OUT_DIR, { recursive: true, force: true });
await build({
  entryPoints,
  bundle: true,
  platform: "node",
  format: "esm",
  outdir: OUT_DIR,
  outbase: "src",
});

const outFiles = entryPoints.map((e) =>
  join(OUT_DIR, e.replace(/^src[\\/]/, "").replace(/\.ts$/, ".js")),
);
const res = spawnSync("node", ["--test", ...outFiles], { stdio: "inherit" });
rmSync(OUT_DIR, { recursive: true, force: true });
process.exit(res.status ?? 1);
```

- [ ] **Step 2: Adicionar script `test` ao package.json**

Em `package.json`, dentro de `"scripts"`, adicione a linha `test` (após `typecheck`):

```json
    "typecheck": "tsc --noEmit",
    "test": "node scripts/run-tests.mjs",
```

- [ ] **Step 3: Ignorar o dir temporário e excluir testes do typecheck**

Adicione ao final de `.gitignore`:

```
.test-tmp/
```

Os arquivos `*.test.ts` usam `node:test`/`node:assert`, sem `@types/node` no projeto. O esbuild os bundla sem checar tipos, mas o `tsc` tentaria e falharia — então exclua-os do typecheck. Em `tsconfig.json`, adicione a chave `exclude` após `"include": ["src/**/*.ts"]`:

```json
  "include": ["src/**/*.ts"],
  "exclude": ["src/**/*.test.ts"]
```

- [ ] **Step 4: Escrever os testes que falham**

Create `src/p/origin-guard.test.ts`:

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeOrigins, isEmbedAllowed } from "./origin-guard";

test("normalizeOrigins: host puro vira https e http", () => {
  assert.deepEqual(normalizeOrigins(["meusite.com"]).sort(), [
    "http://meusite.com",
    "https://meusite.com",
  ]);
});

test("normalizeOrigins: com esquema mantém origem exata (descarta caminho)", () => {
  assert.deepEqual(normalizeOrigins(["https://meusite.com/x/y"]), [
    "https://meusite.com",
  ]);
});

test("normalizeOrigins: ignora vazios e inválidos", () => {
  assert.deepEqual(normalizeOrigins(["", "   ", "http://"]), []);
});

test("isEmbedAllowed: lista vazia libera tudo", () => {
  assert.equal(
    isEmbedAllowed({ origins: [], directaccess: false }, "https://self", ""),
    true,
  );
});

test("isEmbedAllowed: referrer na lista libera", () => {
  assert.equal(
    isEmbedAllowed(
      { origins: ["meusite.com"], directaccess: false },
      "https://self",
      "https://meusite.com/page",
    ),
    true,
  );
});

test("isEmbedAllowed: referrer fora da lista bloqueia", () => {
  assert.equal(
    isEmbedAllowed(
      { origins: ["meusite.com"], directaccess: true },
      "https://self",
      "https://outro.com/",
    ),
    false,
  );
});

test("isEmbedAllowed: self-origin sempre liberado", () => {
  assert.equal(
    isEmbedAllowed(
      { origins: ["meusite.com"], directaccess: false },
      "https://xid4.github.io",
      "https://xid4.github.io/pages/",
    ),
    true,
  );
});

test("isEmbedAllowed: acesso direto respeita directaccess", () => {
  assert.equal(
    isEmbedAllowed({ origins: ["meusite.com"], directaccess: true }, "https://self", ""),
    true,
  );
  assert.equal(
    isEmbedAllowed({ origins: ["meusite.com"], directaccess: false }, "https://self", ""),
    false,
  );
});

test("isEmbedAllowed: referrer malformado bloqueia", () => {
  assert.equal(
    isEmbedAllowed(
      { origins: ["meusite.com"], directaccess: true },
      "https://self",
      "not a url",
    ),
    false,
  );
});
```

- [ ] **Step 5: Rodar os testes e confirmar a falha**

Run: `npm test`
Expected: FAIL — esbuild não resolve `./origin-guard` (módulo ainda não existe).

- [ ] **Step 6: Implementar o módulo**

Create `src/p/origin-guard.ts`:

```ts
// Guarda de origem: decide se o viewer pode ser carregado a partir de um pai.
// Usado por src/p/main.ts antes de carregar o PDF. Barreira de conveniência —
// o parâmetro `p` (que carrega `origins`) é editável na URL, não é proteção
// absoluta.

/** Normaliza entradas de domínio em origens comparáveis (protocolo+host+porta). */
export function normalizeOrigins(entries: string[]): string[] {
  const result = new Set<string>();
  for (const raw of entries) {
    const value = raw.trim();
    if (!value) continue;
    if (/^https?:\/\//i.test(value)) {
      try {
        result.add(new URL(value).origin);
      } catch {
        /* ignora entrada inválida */
      }
      continue;
    }
    // Sem esquema: host puro (porta/caminho opcionais) aceito em https e http.
    const host = value.replace(/^\/+/, "").split("/")[0];
    if (!host) continue;
    for (const scheme of ["https", "http"]) {
      try {
        result.add(new URL(`${scheme}://${host}`).origin);
      } catch {
        /* ignora */
      }
    }
  }
  return [...result];
}

export interface EmbedGuardOptions {
  origins: string[];
  directaccess: boolean;
}

/** Decide se o viewer pode carregar dada a origem própria e o referrer do pai. */
export function isEmbedAllowed(
  opts: EmbedGuardOptions,
  selfOrigin: string,
  referrer: string,
): boolean {
  if (!opts.origins.length) return true; // lista vazia = libera tudo

  const allowed = new Set(normalizeOrigins(opts.origins));
  allowed.add(selfOrigin); // a origem do projeto nunca é bloqueada

  const ref = (referrer ?? "").trim();
  if (!ref) return opts.directaccess; // acesso direto (sem referrer)

  try {
    return allowed.has(new URL(ref).origin);
  } catch {
    return false; // referrer malformado
  }
}
```

- [ ] **Step 7: Rodar os testes e confirmar que passam**

Run: `npm test`
Expected: PASS — todos os testes de `origin-guard.test.ts` verdes.

- [ ] **Step 8: Typecheck**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 9: Commit**

```bash
git add scripts/run-tests.mjs src/p/origin-guard.ts src/p/origin-guard.test.ts package.json .gitignore
git commit -m "feat: guarda de origem para embed + runner de testes"
```

---

### Task 2: Campos `origins` e `directaccess` na config do viewer

**Files:**
- Modify: `src/p/config.ts`
- Test: `src/p/config.test.ts`

**Interfaces:**
- Consumes: `buildConfig(params: URLSearchParams): Config` (existente).
- Produces: `Config` agora inclui `origins: string[]` e `directaccess: boolean`.

- [ ] **Step 1: Escrever os testes que falham**

Create `src/p/config.test.ts`:

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildConfig } from "./config";

function cfg(p: object) {
  const params = new URLSearchParams();
  params.set("p", JSON.stringify(p));
  return buildConfig(params);
}

test("origins default vazio e directaccess default true", () => {
  const c = buildConfig(new URLSearchParams());
  assert.deepEqual(c.origins, []);
  assert.equal(c.directaccess, true);
});

test("origins aceita array no JSON", () => {
  const c = cfg({ u: "x", origins: ["meusite.com", "www.meusite.com"] });
  assert.deepEqual(c.origins, ["meusite.com", "www.meusite.com"]);
});

test("origins aceita string separada por vírgula/linha", () => {
  const c = cfg({ u: "x", origins: "a.com, b.com\n c.com " });
  assert.deepEqual(c.origins, ["a.com", "b.com", "c.com"]);
});

test("directaccess parseia false", () => {
  const c = cfg({ u: "x", directaccess: false });
  assert.equal(c.directaccess, false);
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npm test`
Expected: FAIL — `Config` não tem `origins`/`directaccess` (erro de tipo ou asserção).

- [ ] **Step 3: Adicionar os campos à interface `Config`**

Em `src/p/config.ts`, na interface `Config`, após a linha `title: string;` (dentro do bloco Interface), adicione:

```ts
  // Segurança de embed.
  origins: string[]; // origens-pai autorizadas a embutir o viewer; [] = libera tudo
  directaccess: boolean; // permite abrir direto (sem referrer) quando origins != []
```

- [ ] **Step 4: Adicionar os defaults**

Em `src/p/config.ts`, no objeto `DEFAULTS`, após a linha `title: "",` adicione:

```ts
  origins: [] as string[],
  directaccess: true,
```

- [ ] **Step 5: Adicionar o helper de parsing de lista**

Em `src/p/config.ts`, após a função `toNumber`, adicione:

```ts
function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[\n,]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}
```

- [ ] **Step 6: Popular os campos no retorno de `buildConfig`**

Em `src/p/config.ts`, no objeto retornado por `buildConfig`, após a linha `title: typeof merged.title === "string" ? merged.title : "",` adicione:

```ts
    origins: toStringArray(merged.origins),
    directaccess: toBool(merged.directaccess, true),
```

- [ ] **Step 7: Rodar os testes e confirmar que passam**

Run: `npm test`
Expected: PASS — testes de `config.test.ts` e `origin-guard.test.ts` verdes.

- [ ] **Step 8: Typecheck**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 9: Commit**

```bash
git add src/p/config.ts src/p/config.test.ts
git commit -m "feat: campos origins e directaccess na config do viewer"
```

---

### Task 3: Aplicar a guarda no viewer

**Files:**
- Modify: `src/p/main.ts`

**Interfaces:**
- Consumes: `isEmbedAllowed` (Task 1), `config.origins`/`config.directaccess` (Task 2).
- Produces: nenhuma nova API; efeito colateral de bloquear o carregamento.

- [ ] **Step 1: Importar o guard**

Em `src/p/main.ts`, após a linha `import { SearchController } from "./search";` adicione:

```ts
import { isEmbedAllowed } from "./origin-guard";
```

- [ ] **Step 2: Bloquear no início de `start()`**

Em `src/p/main.ts`, na função `start()`, logo após a linha `applyConfig();` e antes de `viewer.syncState();`, insira:

```ts
  if (!isEmbedAllowed(config, location.origin, document.referrer)) {
    showStatus("Conteúdo indisponível", "Origem não autorizada.");
    return;
  }

```

- [ ] **Step 3: Typecheck**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 4: Build**

Run: `npm run build`
Expected: build conclui sem erros (gera `dist/`).

- [ ] **Step 5: Verificação em browser (bloqueio)**

Abra o viewer buildado (`dist/p/index.html`) com um `p` que restrinja a origem, ex. um link gerado com `origins=meusite.com` e `directaccess=false`, acessando direto (sem referrer).
Expected: aparece "Conteúdo indisponível / Origem não autorizada" e o PDF NÃO carrega.
Depois abra o mesmo link SEM `origins` (ou com `directaccess` ligado) e confirme que o PDF carrega normalmente.

- [ ] **Step 6: Commit**

```bash
git add src/p/main.ts
git commit -m "feat: bloqueia carregamento quando a origem não é autorizada"
```

---

### Task 4: Grupo "Segurança" no gerador de link

**Files:**
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: infra de formulário existente (`GROUPS`, `Field`, `DEFAULTS`, `collect`, `eq`, `buildLink`, `isToggle`).
- Produces: campos de formulário `origins` (texto) e `directaccess` (toggle); payload do link inclui `origins`/`directaccess` quando diferem do default.

- [ ] **Step 1: Permitir string[] em ConfigValue**

Em `src/main.ts`, altere a linha:

```ts
type ConfigValue = string | number | boolean | null;
```

para:

```ts
type ConfigValue = string | number | boolean | null | string[];
```

- [ ] **Step 2: Adicionar a flag `toggle` ao tipo Field**

Em `src/main.ts`, na interface `Field`, após a linha `gen?: boolean; // opção do gerador (não vai no payload do link)` adicione:

```ts
  toggle?: boolean; // renderiza como switch mesmo fora de um grupo `toggles`
```

- [ ] **Step 3: Reconhecer `field.toggle` em `isToggle`**

Em `src/main.ts`, substitua a função `isToggle`:

```ts
function isToggle(group: Group, field: Field): boolean {
  return field.type === undefined && !!group.toggles;
}
```

por:

```ts
function isToggle(group: Group, field: Field): boolean {
  return field.type === undefined && (!!group.toggles || !!field.toggle);
}
```

- [ ] **Step 4: Fazer o toggle respeitar `full`**

Em `src/main.ts`, dentro do bloco `if (isToggle(group, field)) {`, logo após `const row = el("div", "toggle");` adicione:

```ts
      if (field.full) row.style.gridColumn = "1/-1";
```

- [ ] **Step 5: Adicionar `origins`/`directaccess` aos DEFAULTS do gerador**

Em `src/main.ts`, no objeto `DEFAULTS`, após a linha `autofetch: true, stream: true, credentials: false,` adicione:

```ts
  origins: [] as string[], directaccess: true,
```

- [ ] **Step 6: Adicionar o grupo "Segurança"**

Em `src/main.ts`, no array `GROUPS`, antes do grupo `{ title: "Avançado", ... }`, insira:

```ts
  { title: "Segurança", grid: true, fields: [
    { key: "origins", type: "text", label: "Domínios permitidos", full: true,
      placeholder: "meusite.com, www.meusite.com",
      tip: "Origens que podem embutir o visualizador em iframe (separe por vírgula). Vazio = qualquer origem. A própria origem do link é sempre permitida." },
    { key: "directaccess", toggle: true, full: true, label: "Permitir acesso direto",
      tip: "Com domínios cadastrados, permite abrir o link direto (nova aba, sem referrer). Desligado, só carrega embutido em um domínio permitido." },
  ]},
```

- [ ] **Step 7: Converter `origins` para array em `collect`**

Em `src/main.ts`, na função `collect`, substitua o bloco final `else`:

```ts
      } else {
        cfg[field.key] = node.value; // text/url/password
      }
```

por:

```ts
      } else if (field.key === "origins") {
        cfg[field.key] = node.value
          .split(/[\n,]+/)
          .map((item) => item.trim())
          .filter(Boolean);
      } else {
        cfg[field.key] = node.value; // text/url/password
      }
```

- [ ] **Step 8: Comparar arrays em `eq`**

Em `src/main.ts`, substitua a função `eq`:

```ts
function eq(a: ConfigValue, b: ConfigValue): boolean {
  if (a === b) return true;
  if (a == null && b == null) return true;
  return false;
}
```

por:

```ts
function eq(a: ConfigValue, b: ConfigValue): boolean {
  if (a === b) return true;
  if (a == null && b == null) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, index) => value === b[index]);
  }
  return false;
}
```

- [ ] **Step 9: Typecheck**

Run: `npm run typecheck`
Expected: sem erros.

- [ ] **Step 10: Build**

Run: `npm run build`
Expected: build conclui sem erros.

- [ ] **Step 11: Verificação em browser (gerador)**

Abra o gerador buildado (`dist/index.html`).
Expected:
- O grupo "Segurança" aparece com o campo "Domínios permitidos" e o toggle "Permitir acesso direto".
- Com o campo vazio, o link NÃO contém `origins` no payload e a pré-visualização renderiza (mesma origem sempre liberada).
- Ao digitar `meusite.com, www.meusite.com`, o link passa a conter `"origins":["meusite.com","www.meusite.com"]` (decodifique o `p` para confirmar).
- Ao desligar "Permitir acesso direto", o payload passa a conter `"directaccess":false`.

- [ ] **Step 12: Commit**

```bash
git add src/main.ts
git commit -m "feat: grupo Segurança (domínios permitidos) no gerador de link"
```

---

## Notas de verificação final

- `npm test` — funções puras (`normalizeOrigins`, `isEmbedAllowed`, parsing de `config`) verdes.
- `npm run typecheck` — sem erros.
- `npm run build` — gera `dist/` sem erros.
- Browser: bloqueio efetivo com origem não autorizada; pré-visualização e acesso direto seguem funcionando na origem do projeto.
