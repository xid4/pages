# Comparativo de Performance — Visualizador de PDF

Comparação entre as duas versões do visualizador de PDF:

- **NOVA** — `docs/p/index.html`
- **LEGADA** — `docs/legacy/p/index.html`

Data dos testes: **2026-08-07**

---

## Contexto

As duas versões são **o mesmo aplicativo**: mesma UI (toolbar, busca, watermark, links,
temas, bloqueio de print/download/menu de contexto), mesmos IDs de elementos e o **mesmo
motor pdf.js 6.1.200** carregado do CDN (jsdelivr). A diferença está inteiramente no
JavaScript embutido no HTML:

| | NOVA (`docs/p`) | LEGADA (`docs/legacy/p`) |
|---|---|---|
| JS embutido | minificado limpo (~20 KB) | **ofuscado** com javascript-obfuscator (~107 KB) |
| Assinatura | nomes curtos legíveis (`x`, `v`, `q`…) | 3.865 refs `_0x****`, string-array rotativo + control-flow flattening |
| pdf.js | 6.1.200 via CDN | 6.1.200 via CDN (idêntico) |

Como o "peso pesado" real (pdf.mjs + worker, do CDN) é o mesmo nas duas, a diferença de
performance vem só do wrapper HTML/JS embutido.

---

## Como os testes foram executados

Ambiente: macOS (Darwin 25.5.0), Node v26.5.0, Google Chrome (headless), Lighthouse via `npx`.

PDF de teste: `https://themas-aws.s3.sa-east-1.amazonaws.com/cursos/EyiU5TnKSfVLBCAaRQCPTjZOHuLLfDsD.pdf`
(Content-Type `application/pdf`, 188.950 bytes / ~185 KB, HTTP 200 no S3 `sa-east-1`).

### 1. Tamanho de transferência (raw / gzip / brotli)

```bash
cd docs
# raw
wc -c < p/index.html
wc -c < legacy/p/index.html
# gzip (o que normalmente trafega)
gzip -c p/index.html | wc -c
gzip -c legacy/p/index.html | wc -c
# brotli (se disponível)
brotli -c p/index.html | wc -c
brotli -c legacy/p/index.html | wc -c
```

### 2. Lighthouse (mediana de 3 rodadas)

Servidor estático local + Lighthouse em Chrome headless, preset desktop, apenas a
categoria de performance. Rodado **3× por versão** para reduzir ruído das dependências
externas (CDN do pdf.js + download do PDF); usada a **mediana**.

```bash
# subir servidor estático a partir de docs/
cd docs
python3 -m http.server 8080 &

# URL do PDF codificada para o parâmetro ?u=
PDF="https%3A%2F%2Fthemas-aws.s3.sa-east-1.amazonaws.com%2Fcursos%2FEyiU5TnKSfVLBCAaRQCPTjZOHuLLfDsD.pdf"

# 3 rodadas para cada versão
for v in p legacy/p; do
  for i in 1 2 3; do
    npx -y lighthouse "http://localhost:8080/$v/?u=$PDF" \
      --only-categories=performance --preset=desktop \
      --chrome-flags="--headless=new --no-sandbox" \
      --output=json --output-path=/tmp/run_$i.json --quiet
  done
done
```

> Observação sobre ruído: uma única rodada isolada chegou a inverter o resultado
> (por variação de rede do CDN). Por isso o comparativo confiável usa a **mediana de 3
> rodadas** — nela a tendência ficou estável (a NOVA marcou 207–212 ms de FCP nas 3
> execuções; a LEGADA ficou em 287 ms nas 3).

---

## Resultados

### Tamanho de transferência

| Compressão | NOVA `docs/p` | LEGADA `docs/legacy/p` | Diferença |
|---|---|---|---|
| Raw | 21,6 KB (21.579 B) | 113,7 KB (113.712 B) | **5,3×** |
| **gzip** | **7,7 KB (7.740 B)** | **42,5 KB (42.500 B)** | **5,5×** |
| brotli | 6,8 KB (6.802 B) | 36,5 KB (36.468 B) | 5,4× |

A ofuscação comprime mal (strings hex quase aleatórias): mesmo com gzip são ~35 KB a mais
no HTML — e esse HTML é o recurso que bloqueia o primeiro paint.

### Lighthouse (mediana de 3 rodadas, preset desktop, headless)

| Métrica (mediana) | NOVA | LEGADA | Vencedor |
|---|---|---|---|
| Performance score | 100 | 100 | empate |
| **FCP** (First Contentful Paint) | **208 ms** | 287 ms | Nova (−28%) |
| **LCP** (Largest Contentful Paint) | **208 ms** | 287 ms | Nova |
| **Speed Index** | **414 ms** | 463 ms | Nova |
| TTI (Time to Interactive) | 208 ms | 287 ms | Nova |
| TBT (Total Blocking Time) | 0 ms | 0 ms | empate |
| JS bootup | ~0 ms | ~0 ms | empate |
| Main-thread total | 97 ms | 87 ms | ~empate (dentro do ruído) |

Rodadas individuais (para transparência):

- **NOVA:** FCP = [212, 208, 207] ms · Speed Index = [403, 414, 451] ms · bootup = [3, 0, 0] ms
- **LEGADA:** FCP = [287, 287, 287] ms · Speed Index = [469, 463, 452] ms · bootup = [0, 0, 0] ms

---

## Leitura dos resultados

- **A NOVA carrega consistentemente mais rápido** — FCP/LCP/TTI ~28% melhores (~80 ms),
  Speed Index melhor. A vantagem vem direto do HTML **5,5× menor** (gzip).
- **Ambas pontuam 100/100** porque, no desktop com boa banda, o app é leve e o gargalo
  real (baixar o pdf.js do CDN + o PDF) é idêntico nas duas. Por isso `TBT` e `JS bootup`
  empatam em ~0: o overhead de execução da ofuscação existe, mas é desprezível perto do
  trabalho do pdf.js.
- A diferença **apareceria mais** em **rede lenta/mobile** (os ~35 KB extras pesam sob 3G/4G
  ruim) e em **CPUs fracas** (parse do JS ofuscado). O preset desktop esconde parte disso.

### Conclusão

A versão **NOVA (`docs/p`) é mais performática**: mesma nota Lighthouse, porém carrega mais
rápido e é 5,5× mais leve na rede, com margem que só cresce em conexões piores. A ofuscação
da versão legada custa tamanho/performance reais em troca de uma proteção de conteúdo que é
contornável de qualquer forma (a URL do PDF aparece na aba Network do DevTools). Proteção
real de conteúdo precisa ser feita no servidor (URLs assinadas/expiráveis).

---

## Reproduzir / próximos testes

Para expor o pior caso (mobile + rede lenta), repetir o Lighthouse com:

```bash
npx -y lighthouse "http://localhost:8080/p/?u=$PDF" \
  --only-categories=performance \
  --form-factor=mobile --throttling-method=simulate \
  --chrome-flags="--headless=new --no-sandbox" --view
```

Dicas de medição:
- Rodar cada teste 3× e usar a **mediana** (dependências externas geram ruído).
- Comparar sempre com o **mesmo PDF** e cache desabilitado.
- Para isolar o custo do wrapper (sem o pdf.js do CDN), comparar o tamanho gzip do HTML e
  o tempo de "Evaluate/Compile Script" do `index.html` no painel Performance do DevTools.
