#!/usr/bin/env node
"use strict";

// Gera a página do "Gerador de Link" a partir de src/{index.html,styles.css,main.ts}
// e escreve o resultado em dist/index.html.

const fs = require("fs");
const path = require("path");
const esbuild = require("esbuild");
const CleanCSS = require("clean-css");

const ROOT = path.resolve(__dirname, "..");
const SRC = path.join(ROOT, "src");
const OUT = path.join(ROOT, "dist", "index.html");

async function bundle() {
  const result = await esbuild.build({
    entryPoints: [path.join(SRC, "main.ts")],
    bundle: true,
    format: "esm",
    target: "es2022",
    platform: "browser",
    minify: true,
    legalComments: "none",
    write: false,
  });
  return result.outputFiles[0].text.trim();
}

function minifyCss() {
  const css = fs.readFileSync(path.join(SRC, "styles.css"), "utf8");
  const out = new CleanCSS({ level: 2 }).minify(css);
  if (out.errors.length) throw new Error(out.errors.join("\n"));
  return out.styles;
}

async function main() {
  const template = fs.readFileSync(path.join(SRC, "index.html"), "utf8");
  const [js, css] = [await bundle(), minifyCss()];

  const html = template
    .replace("/* __STYLES__ */", () => css)
    .replace("/* __BUNDLE__ */", () => js);

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, html, "utf8");
  console.log(`  ✔ src → ${path.relative(ROOT, OUT)} (js ${js.length}b, css ${css.length}b)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
