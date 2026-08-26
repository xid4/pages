// Guarda de origem: decide se o viewer pode ser carregado a partir de um pai.
// Usado por src/p/main.ts antes de carregar o PDF. Barreira de conveniência —
// o parâmetro `p` (que carrega `origins`) é editável na URL, não é proteção
// absoluta.
//
// Sintaxe de entrada:
//   - "meusite.com"        → origem exata (https e http)
//   - "https://meusite.com"→ origem exata só nesse esquema
//   - "*.hotmart.com"      → o domínio base (hotmart.com) e TODOS os subdomínios
//                            (app.hotmart.com, pay.hotmart.com…), em qualquer esquema

/** Extrai o domínio base de uma entrada curinga `*.dominio.com`; senão null. */
function wildcardBaseOf(value: string): string | null {
  const host = value
    .replace(/^https?:\/\//i, "")
    .replace(/^\/+/, "")
    .split("/")[0]
    .toLowerCase();
  if (!host.startsWith("*.")) return null;
  const base = host.slice(2);
  return base || null;
}

interface ParsedOrigins {
  origins: Set<string>; // origens exatas (protocolo+host+porta) para match ===
  wildcards: string[]; // domínios base; casam com host === base ou host termina em "." + base
}

function parseEntries(entries: string[]): ParsedOrigins {
  const origins = new Set<string>();
  const wildcards: string[] = [];
  for (const raw of entries) {
    const value = raw.trim();
    if (!value) continue;

    const wildcard = wildcardBaseOf(value);
    if (wildcard) {
      wildcards.push(wildcard);
      continue;
    }

    if (/^https?:\/\//i.test(value)) {
      try {
        origins.add(new URL(value).origin);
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
        origins.add(new URL(`${scheme}://${host}`).origin);
      } catch {
        /* ignora */
      }
    }
  }
  return { origins, wildcards };
}

/** Normaliza entradas em origens exatas comparáveis (ignora curingas `*.`). */
export function normalizeOrigins(entries: string[]): string[] {
  return [...parseEntries(entries).origins];
}

function hostMatchesWildcard(host: string, base: string): boolean {
  return host === base || host.endsWith("." + base);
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

  const { origins, wildcards } = parseEntries(opts.origins);
  origins.add(selfOrigin); // a origem do projeto nunca é bloqueada

  const ref = (referrer ?? "").trim();
  if (!ref) return opts.directaccess; // acesso direto (sem referrer)

  let url: URL;
  try {
    url = new URL(ref);
  } catch {
    return false; // referrer malformado
  }

  if (origins.has(url.origin)) return true;

  const host = url.hostname.toLowerCase();
  return wildcards.some((base) => hostMatchesWildcard(host, base));
}
