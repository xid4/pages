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
