# Gerando o parâmetro `p` ofuscado

O visualizador de PDF (`https://xid4.github.io/pages/p/`) recebe **toda a
configuração num único parâmetro `p`**, que é um objeto **JSON** com a URL do PDF
na chave `u` e as demais opções (ver a lista completa em
[`pdfjs/parameters.md`](pdfjs/parameters.md)).

Esse JSON pode ir na URL de forma **legível** (URL-encoded) ou **ofuscada**
(invertido e/ou em Base64), para que a configuração não fique evidente na barra
de endereços. **A ofuscação é só conveniência/obscuridade — não é segurança:** o
PDF ainda trafega para o navegador e o JSON pode ser recuperado.

---

## Como o visualizador lê o `p`

Ao carregar, ele tenta decodificar o valor de `p` **nesta ordem**, ficando com o
primeiro que resultar num objeto JSON válido
(ver `src/p/config.ts#resolveConfig` e `src/p/decode.ts`):

| # | Estratégia (nome)         | O visualizador aplica                     | Você gera com…                       |
|---|---------------------------|-------------------------------------------|--------------------------------------|
| 1 | `JSON`                    | `JSON.parse(p)`                           | o próprio JSON                       |
| 2 | `invertido_JSON`          | `JSON.parse(reverse(p))`                  | `reverse(json)`                      |
| 3 | `Base64_JSON`             | `JSON.parse(base64_decode(p))`            | `base64(json)`                       |
| 4 | `invertido_Base64_JSON`   | `JSON.parse(base64_decode(reverse(p)))`   | `reverse(base64(json))`              |
| 5 | `Base64_invertido_JSON` ⭐ | `JSON.parse(reverse(base64_decode(p)))`   | `base64(reverse(json))`              |

⭐ **Padrão recomendado:** `Base64_invertido_JSON` — o `p` é um Base64 que, ao
ser decodificado, revela o **JSON invertido**. Ou seja: serializa o JSON,
**inverte** a string e codifica em **Base64**.

> O Base64 aceito é tanto o tradicional quanto o *URL-safe* (`-`/`_`), com
> *padding* opcional — a função `decodeBase64` recoloca o `=` que faltar.

---

## Passo a passo (padrão `Base64_invertido_JSON`)

Partindo da configuração:

```json
{"u":"https://exemplo.com/doc.pdf","download":true}
```

1. **Serializa** o JSON de forma compacta (sem espaços):
   `{"u":"https://exemplo.com/doc.pdf","download":true}`
2. **Inverte** a string (de trás para frente):
   `}eurt:"daolnwod",...`
3. Codifica em **Base64** (URL-safe, sem padding) → esse é o valor de `p`.
4. Monta a URL final: `https://xid4.github.io/pages/p/?p=<valor>`

---

## Código de referência (Python)

O gerador completo está em [`scripts/xid4_page.py`](scripts/xid4_page.py) —
classe `Xid4Page` com o método `build_url_pdf(...)`, que aceita **todos** os
parâmetros do visualizador e valida o *round-trip* da ofuscação.

### Uso da classe

```python
from xid4_page import Xid4Page   # scripts/xid4_page.py

page = Xid4Page()

# Padrão (Base64_invertido_JSON) — a ofuscação é o default do método:
url = page.build_url_pdf(
    "https://exemplo.com/doc.pdf",
    download=True,
    search=True,
    theme="light",
    page=3,
    watermark="CONFIDENCIAL",
)
print(url)
# -> https://xid4.github.io/pages/p/?p=...

# Escolhendo outra estratégia:
url2 = page.build_url_pdf(
    "https://exemplo.com/doc.pdf",
    ofuscation_param="Base64_JSON",
)
```

> Observação: no Python o parâmetro chama-se `print_` (a palavra `print` é
> reservada), mas ele é serializado como a chave `"print"` no JSON.

### Trecho mínimo (sem a classe)

Só para ilustrar o padrão `Base64_invertido_JSON`:

```python
import base64
import json
from urllib.parse import urlencode

def build_p(config: dict) -> str:
    """base64(reverse(json))  ->  visualizador faz reverse(base64_decode(p))."""
    payload = json.dumps(config, ensure_ascii=False, separators=(",", ":"))
    invertido = payload[::-1]
    p = base64.urlsafe_b64encode(invertido.encode("utf-8")).decode("ascii").rstrip("=")
    return p

config = {"u": "https://exemplo.com/doc.pdf", "download": True}
url = f"https://xid4.github.io/pages/p/?{urlencode({'p': build_p(config)})}"
print(url)
```

As outras estratégias são apenas combinações de `reverse` (`s[::-1]`) e
`base64` na ordem indicada na tabela acima:

```python
# JSON                     ->  payload
# invertido_JSON           ->  payload[::-1]
# Base64_JSON              ->  b64(payload)
# invertido_Base64_JSON    ->  b64(payload)[::-1]
# Base64_invertido_JSON    ->  b64(payload[::-1])      (padrão)
```

---

## Verificando o resultado

Cole a URL gerada no navegador. Se preferir conferir a decodificação por fora
(padrão `Base64_invertido_JSON`):

```python
import base64, json

def decode_p(p: str) -> dict:
    padded = p + "=" * (-len(p) % 4)
    invertido = base64.urlsafe_b64decode(padded.encode()).decode("utf-8")
    return json.loads(invertido[::-1])
```

Se `decode_p(p)` devolver a mesma configuração que você codificou, a URL está
correta. (A classe `Xid4Page` já faz essa validação automaticamente ao gerar.)
