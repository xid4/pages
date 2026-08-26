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
