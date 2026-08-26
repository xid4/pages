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
