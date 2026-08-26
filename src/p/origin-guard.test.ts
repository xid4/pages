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

test("normalizeOrigins: ignora entradas curinga", () => {
  assert.deepEqual(normalizeOrigins(["*.hotmart.com"]), []);
});

test("isEmbedAllowed: curinga libera subdomínio", () => {
  assert.equal(
    isEmbedAllowed(
      { origins: ["*.hotmart.com"], directaccess: false },
      "https://self",
      "https://app.hotmart.com/checkout",
    ),
    true,
  );
});

test("isEmbedAllowed: curinga libera o domínio base", () => {
  assert.equal(
    isEmbedAllowed(
      { origins: ["*.hotmart.com"], directaccess: false },
      "https://self",
      "https://hotmart.com/",
    ),
    true,
  );
});

test("isEmbedAllowed: curinga vale em qualquer esquema", () => {
  assert.equal(
    isEmbedAllowed(
      { origins: ["*.hotmart.com"], directaccess: false },
      "https://self",
      "http://pay.hotmart.com/",
    ),
    true,
  );
});

test("isEmbedAllowed: curinga não casa domínio parecido", () => {
  assert.equal(
    isEmbedAllowed(
      { origins: ["*.hotmart.com"], directaccess: true },
      "https://self",
      "https://evilhotmart.com/",
    ),
    false,
  );
  assert.equal(
    isEmbedAllowed(
      { origins: ["*.hotmart.com"], directaccess: true },
      "https://self",
      "https://hotmart.com.evil.com/",
    ),
    false,
  );
});
