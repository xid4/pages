#!/usr/bin/env python3
"""Gerador de links para o visualizador de PDF do xid4 (parâmetro `p`).

O visualizador (`https://xid4.github.io/pages/p/`) recebe toda a configuração
num único parâmetro `p`, que é um JSON possivelmente "embaralhado". Ao ler, ele
tenta decodificar o valor nesta ordem, ficando com o primeiro que resultar num
objeto JSON válido (ver `src/p/config.ts#resolveConfig`):

    1. JSON.parse(raw)                              -> "JSON"
    2. JSON.parse(reverse(raw))                     -> "invertido_JSON"
    3. JSON.parse(base64_decode(raw))               -> "Base64_JSON"
    4. JSON.parse(base64_decode(reverse(raw)))      -> "invertido_Base64_JSON"
    5. JSON.parse(reverse(base64_decode(raw)))      -> "Base64_invertido_JSON"

Esta classe monta o valor `p` aplicando o **inverso** de uma dessas estratégias.
O padrão é `Base64_invertido_JSON`, ou seja: serializa o JSON, inverte a string
e codifica em Base64 — o visualizador decodifica o Base64 e inverte de volta.

Uso:
    page = Xid4Page()
    url = page.build_url_pdf(
        "https://exemplo.com/doc.pdf",
        download=True,
        search=True,
        theme="light",
    )
"""

from __future__ import annotations

import base64
import json
import re
from typing import Optional, Union
from urllib.parse import urlencode


class Xid4Page:
    """Constrói URLs para o visualizador de PDF do xid4 (GitHub Pages)."""

    # Base pública do visualizador moderno que entende o parâmetro `p`.
    BASE_URL = "https://xid4.github.io/pages/p/"

    def __init__(self, base_url: Optional[str] = None) -> None:
        # Garante exatamente uma "/" ao final para concatenar `?p=...`.
        self.base_url = (base_url or self.BASE_URL).rstrip("/") + "/"

    # ------------------------------------------------------------------
    # Base64 URL-safe sem padding (o visualizador aceita "-"/"_" e "+"/"/",
    # e recoloca o "=" que falta — ver `src/p/decode.ts#decodeBase64`).
    # ------------------------------------------------------------------

    @staticmethod
    def _b64_encode(text: str) -> str:
        raw = base64.urlsafe_b64encode(text.encode("utf-8")).decode("ascii")
        return raw.rstrip("=")

    @staticmethod
    def _b64_decode(text: str) -> str:
        padded = text + "=" * (-len(text) % 4)
        return base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8")

    @staticmethod
    def _normalize_origins(
        origins: Optional[Union[str, list, tuple]],
    ) -> Optional[list]:
        """Normaliza `origins` numa lista de domínios (ou ``None`` se vazia).

        Aceita uma string separada por vírgula/quebra de linha ou uma
        lista/tupla. Devolve ``None`` quando não há nenhuma origem — assim a
        chave é omitida do JSON e o visualizador libera qualquer origem.
        """
        if origins is None:
            return None
        if isinstance(origins, str):
            items = [part.strip() for part in re.split(r"[\n,]+", origins)]
        else:
            items = [str(part).strip() for part in origins]
        items = [item for item in items if item]
        return items or None

    # ------------------------------------------------------------------
    # Estratégias de ofuscação. Cada `encode` recebe o JSON (str) e devolve
    # o valor a colocar em `p`; `decode` reproduz o que o visualizador faz,
    # usado para validar o round-trip.
    # ------------------------------------------------------------------

    _ENCODERS = {
        "JSON": lambda s: s,
        "invertido_JSON": lambda s: s[::-1],
        "Base64_JSON": lambda s: Xid4Page._b64_encode(s),
        # viewer: reverse(raw) -> base64_decode -> JSON
        "invertido_Base64_JSON": lambda s: Xid4Page._b64_encode(s)[::-1],
        # viewer: base64_decode(raw) -> reverse -> JSON   (PADRÃO)
        "Base64_invertido_JSON": lambda s: Xid4Page._b64_encode(s[::-1]),
    }

    _DECODERS = {
        "JSON": lambda r: r,
        "invertido_JSON": lambda r: r[::-1],
        "Base64_JSON": lambda r: Xid4Page._b64_decode(r),
        "invertido_Base64_JSON": lambda r: Xid4Page._b64_decode(r[::-1]),
        "Base64_invertido_JSON": lambda r: Xid4Page._b64_decode(r)[::-1],
    }

    # ------------------------------------------------------------------
    # API principal
    # ------------------------------------------------------------------

    def build_url_pdf(
        self,
        pdf_url: str,
        *,
        # -- Fonte / carregamento --
        password: Optional[str] = None,
        credentials: Optional[bool] = None,
        autofetch: Optional[bool] = None,
        stream: Optional[bool] = None,
        # -- Navegação / página inicial --
        page: Optional[int] = None,
        rotate: Optional[int] = None,
        # -- Zoom e ajuste --
        zoom: Optional[Union[int, float, str]] = None,
        fit: Optional[str] = None,
        minzoom: Optional[Union[int, float]] = None,
        maxzoom: Optional[Union[int, float]] = None,
        zoomstep: Optional[Union[int, float]] = None,
        # -- Controles de UI --
        toolbar: Optional[bool] = None,
        nav: Optional[bool] = None,
        zoomctrl: Optional[bool] = None,
        # -- Permissões (padrão do visualizador: tudo restrito) --
        download: Optional[bool] = None,
        print_: Optional[bool] = None,
        contextmenu: Optional[bool] = None,
        hotkeys: Optional[bool] = None,
        select: Optional[bool] = None,
        search: Optional[bool] = None,
        links: Optional[bool] = None,
        fullscreen: Optional[bool] = None,
        # -- Interface --
        theme: Optional[str] = None,
        watermark: Optional[str] = None,
        title: Optional[str] = None,
        # -- Segurança de embed --
        origins: Optional[Union[str, list, tuple]] = None,
        directaccess: Optional[bool] = None,
        # -- Ofuscação --
        ofuscation_param: str = "Base64_invertido_JSON",
    ) -> str:
        """Monta o link final do visualizador para `pdf_url`.

        Apenas os parâmetros informados (diferentes de ``None``) entram no JSON;
        os demais usam os padrões do próprio visualizador. Devolve a URL no
        formato ``https://xid4.github.io/pages/p/?p=...``.

        `print_` mapeia para a chave ``print`` no JSON (evita a palavra
        reservada do Python).

        `origins` restringe quais origens-pai podem embutir o visualizador em
        iframe (checagem via ``document.referrer``). Aceita uma lista/tupla de
        domínios ou uma string separada por vírgula/quebra de linha; lista vazia
        (ou ``None``) libera qualquer origem. A própria origem do link é sempre
        permitida. `directaccess` controla se o link ainda abre em acesso direto
        (nova aba, sem referrer) quando há domínios cadastrados — padrão do
        visualizador é ``True``.
        """
        if not pdf_url or not str(pdf_url).strip():
            raise ValueError("pdf_url é obrigatório.")
        if ofuscation_param not in self._ENCODERS:
            raise ValueError(
                f"ofuscation_param inválido: {ofuscation_param!r}. "
                f"Opções: {', '.join(self._ENCODERS)}"
            )

        # `u` sempre presente; os demais só quando explicitamente definidos.
        config: dict = {"u": str(pdf_url).strip()}

        options = {
            "password": password,
            "credentials": credentials,
            "autofetch": autofetch,
            "stream": stream,
            "page": page,
            "rotate": rotate,
            "zoom": zoom,
            "fit": fit,
            "minzoom": minzoom,
            "maxzoom": maxzoom,
            "zoomstep": zoomstep,
            "toolbar": toolbar,
            "nav": nav,
            "zoomctrl": zoomctrl,
            "download": download,
            "print": print_,
            "contextmenu": contextmenu,
            "hotkeys": hotkeys,
            "select": select,
            "search": search,
            "links": links,
            "fullscreen": fullscreen,
            "theme": theme,
            "watermark": watermark,
            "title": title,
            "origins": self._normalize_origins(origins),
            "directaccess": directaccess,
        }
        config.update({k: v for k, v in options.items() if v is not None})

        return self.build_url_from_config(config, ofuscation_param=ofuscation_param)

    def build_url_from_config(
        self,
        config: dict,
        *,
        ofuscation_param: str = "Base64_invertido_JSON",
    ) -> str:
        """Ofusca um dicionário de configuração já pronto e monta a URL."""
        param = self.encode_param(config, ofuscation_param)
        return f"{self.base_url}?{urlencode({'p': param})}"

    # ------------------------------------------------------------------
    # Baixo nível
    # ------------------------------------------------------------------

    def encode_param(
        self,
        config: dict,
        ofuscation_param: str = "Base64_invertido_JSON",
    ) -> str:
        """Serializa `config` em JSON e aplica a estratégia de ofuscação.

        Valida o round-trip (decodifica de volta) antes de devolver.
        """
        payload = json.dumps(config, ensure_ascii=False, separators=(",", ":"))
        raw = self._ENCODERS[ofuscation_param](payload)

        # Sanity check: o valor precisa voltar exatamente ao JSON original.
        if json.loads(self._DECODERS[ofuscation_param](raw)) != config:
            raise RuntimeError("Round-trip da ofuscação falhou.")
        return raw


if __name__ == "__main__":
    page = Xid4Page()

    pdf_url = "https://pdfobject.com/pdf/sample.pdf"
    exemplo = page.build_url_pdf(
        pdf_url,
        download=True,
        search=True,
        select=True,
        theme="light",
        page=3,
        watermark="CONFIDENCIAL",
    )
    print("Padrão (Base64_invertido_JSON):")
    print(exemplo)

    print("\nCom domínios permitidos (embed restrito):")
    print(
        page.build_url_pdf(
            pdf_url,
            origins=["meusite.com", "www.meusite.com"],
            directaccess=False,
        )
    )

    print("\nMesma config em todas as estratégias de ofuscação:")
    cfg = {"u": pdf_url, "download": False, "select": True}
    for estrategia in Xid4Page._ENCODERS:
        print(f"  {estrategia:24s} {page.build_url_from_config(cfg, ofuscation_param=estrategia)}")
