// Gerador de Link — Visualizador de PDF
// Monta o link para o visualizador (/p/) a partir de um formulário e mostra a
// pré-visualização num iframe. Todos os parâmetros do viewer estão mapeados aqui.

type ConfigValue = string | number | boolean | null | string[];

// Formatos aceitos pelo visualizador (ver resolveConfig em src/p/config.ts).
// A chave descreve a transformação de codificação; o rótulo, o formato de decodificação.
type Encoding = "direct" | "rev" | "b64" | "revb64" | "b64rev";

interface Field {
  key: string;
  label: string;
  tip?: string;
  gen?: boolean; // opção do gerador (não vai no payload do link)
  full?: boolean; // ocupa a linha inteira do grid
  type?: "url" | "text" | "password" | "number" | "select"; // ausente = toggle em grupo `toggles`
  placeholder?: string;
  min?: number;
  step?: number;
  options?: [string, string][];
  toggle?: boolean; // renderiza como switch mesmo fora de um grupo `toggles`
}

interface Group {
  title: string;
  grid?: boolean;
  toggles?: boolean;
  fields: Field[];
}

// URL base pública do visualizador (editável no formulário, campo "Avançado")
const VIEWER_BASE = "https://xid4.github.io/pages/p/";

// Padrões do visualizador (precisam bater exatamente com o app em /p/)
const DEFAULTS: Record<string, ConfigValue> = {
  u: "", password: "", title: "", watermark: "",
  theme: "dark", fit: "width", page: 1, rotate: 0,
  zoom: null, minzoom: 0.5, maxzoom: 3, zoomstep: 0.25,
  toolbar: true, nav: true, zoomctrl: true, search: true, fullscreen: true,
  download: false, print: false, select: false, contextmenu: false, hotkeys: false, links: true,
  autofetch: true, stream: true, credentials: false,
  origins: [] as string[], directaccess: true,
};

// Valor inicial do campo de URL do PDF (só o valor inicial; o padrão do viewer segue vazio)
const INITIAL_URL = "https://pdfobject.com/pdf/sample.pdf";

// Esquema de todos os parâmetros. `tip` = texto do balão de ajuda [?]
const GROUPS: Group[] = [
  { title: "PDF", grid: true, fields: [
    { key: "u", type: "url", label: "URL do PDF", full: true,
      tip: "URL HTTP/HTTPS direta do arquivo .pdf que será exibido." },
    { key: "title", type: "text", label: "Título da aba",
      tip: "Texto exibido no título/aba do navegador ao abrir o visualizador." },
    { key: "watermark", type: "text", label: "Marca d'água",
      tip: "Texto sobreposto na diagonal em todas as páginas (marca d'água)." },
    { key: "password", type: "password", label: "Senha do PDF",
      tip: "Senha para abrir PDFs protegidos. Deixe vazio se não houver." },
  ]},
  { title: "Exibição", grid: true, fields: [
    { key: "theme", type: "select", label: "Tema", options: [["dark", "Escuro"], ["light", "Claro"]],
      tip: "Tema de cores da interface do visualizador." },
    { key: "fit", type: "select", label: "Ajuste inicial", options: [["width", "Ajustar à largura"], ["none", "Zoom fixo"]],
      tip: "Como a página é dimensionada ao abrir: ajustar à largura ou usar o zoom fixo definido." },
    { key: "page", type: "number", label: "Página inicial", min: 1, step: 1,
      tip: "Número da página exibida ao abrir o documento." },
    { key: "rotate", type: "select", label: "Rotação", options: [["0", "0°"], ["90", "90°"], ["180", "180°"], ["270", "270°"]],
      tip: "Rotação aplicada a todas as páginas, em graus." },
    { key: "zoom", type: "number", label: "Zoom inicial", placeholder: "auto", step: 0.25, min: 0,
      tip: "Nível de zoom inicial (1 = 100%). Vazio = automático (usa o Ajuste inicial)." },
    { key: "zoomstep", type: "number", label: "Passo do zoom", step: 0.05, min: 0.05,
      tip: "Quanto o zoom muda a cada clique nos botões + e −." },
    { key: "minzoom", type: "number", label: "Zoom mínimo", step: 0.25, min: 0.1,
      tip: "Menor nível de zoom permitido." },
    { key: "maxzoom", type: "number", label: "Zoom máximo", step: 0.25, min: 0.1,
      tip: "Maior nível de zoom permitido." },
  ]},
  { title: "Interface", toggles: true, fields: [
    { key: "toolbar", label: "Barra de ferramentas", tip: "Mostra ou oculta toda a barra superior do visualizador." },
    { key: "nav", label: "Navegação", tip: "Exibe os botões de página anterior/próxima." },
    { key: "zoomctrl", label: "Controles de zoom", tip: "Exibe os botões +, − e ajustar à largura." },
    { key: "search", label: "Busca no texto", tip: "Ativa a busca de texto (botão e atalho Ctrl/Cmd+F)." },
    { key: "fullscreen", label: "Tela cheia", tip: "Exibe o botão de tela cheia." },
  ]},
  { title: "Permissões", toggles: true, fields: [
    { key: "download", label: "Download", tip: "Exibe o botão de baixar o PDF. Desligado, oculta o download." },
    { key: "print", label: "Impressão", tip: "Permite imprimir. Desligado, bloqueia a impressão (Ctrl+P e diálogo)." },
    { key: "select", label: "Seleção de texto", tip: "Permite selecionar e copiar o texto do documento." },
    { key: "contextmenu", label: "Menu de contexto", tip: "Permite o menu do botão direito do mouse." },
    { key: "hotkeys", label: "Atalhos do navegador", tip: "Permite atalhos como Ctrl+S e Ctrl+P. Desligado, eles são bloqueados." },
    { key: "links", label: "Links clicáveis", tip: "Ativa links clicáveis do PDF e URLs detectadas no texto." },
  ]},
  { title: "Carregamento", toggles: true, fields: [
    { key: "autofetch", label: "Auto-fetch", tip: "Baixa o arquivo inteiro de uma vez. Desligado, baixa sob demanda (melhor para PDFs grandes)." },
    { key: "stream", label: "Streaming", tip: "Renderiza conforme o arquivo é baixado." },
    { key: "credentials", label: "Enviar credenciais", tip: "Envia cookies/credenciais na requisição do PDF (CORS withCredentials)." },
  ]},
  { title: "Segurança", grid: true, fields: [
    { key: "origins", type: "text", label: "Domínios permitidos", full: true,
      placeholder: "meusite.com, *.hotmart.com",
      tip: "Origens que podem embutir o visualizador em iframe (separe por vírgula). Vazio = qualquer origem. Use *.dominio.com para liberar o domínio e todos os subdomínios. A própria origem do link é sempre permitida." },
    { key: "directaccess", toggle: true, full: true, label: "Permitir acesso direto",
      tip: "Com domínios cadastrados, permite abrir o link direto (nova aba, sem referrer). Desligado, só carrega embutido em um domínio permitido." },
  ]},
  { title: "Avançado", grid: true, fields: [
    { key: "__base", type: "text", label: "URL base do visualizador", gen: true,
      tip: "Endereço onde o visualizador (/p/) está publicado. Usado para montar o link." },
    { key: "__enc", type: "select", label: "Formato do parâmetro", gen: true,
      options: [
        ["direct", "JSON direto"],
        ["rev", "JSON invertido"],
        ["b64", "Base64 + JSON"],
        ["revb64", "invertido + Base64 + JSON"],
        ["b64rev", "Base64 + invertido + JSON"],
      ],
      tip: "Como o parâmetro é codificado no link. O visualizador detecta o formato automaticamente; os invertidos/Base64 deixam a configuração menos legível na URL." },
  ]},
];

// --------------------------------------------------------------------------
// helpers de DOM
// --------------------------------------------------------------------------

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  attrs?: Record<string, string>,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (attrs) for (const k in attrs) node.setAttribute(k, attrs[k]);
  return node;
}

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Elemento #${id} não encontrado.`);
  return node as T;
}

function isToggle(group: Group, field: Field): boolean {
  return field.type === undefined && (!!group.toggles || !!field.toggle);
}

// cria o ícone [?] com balão de ajuda
function help(tip: string | undefined): HTMLElement | null {
  if (!tip) return null;
  const h = el("span", "help", { "data-tip": tip, role: "img", "aria-label": "Ajuda: " + tip, tabindex: "0" });
  h.textContent = "?";
  return h;
}

// --------------------------------------------------------------------------
// render do formulário
// --------------------------------------------------------------------------

const controls = byId<HTMLElement>("controls");

for (const group of GROUPS) {
  const sec = el("div", "group");
  const heading = el("h2");
  heading.textContent = group.title;
  sec.appendChild(heading);

  let host: HTMLElement = sec;
  if (group.grid) { host = el("div", "grid2"); sec.appendChild(host); }
  if (group.toggles) { host = el("div", "toggles"); sec.appendChild(host); }

  for (const field of group.fields) {
    if (isToggle(group, field)) {
      // toggle compacto: switch + rótulo + [?]
      const row = el("div", "toggle");
      if (field.full) row.style.gridColumn = "1/-1";
      const sw = el("label", "switch");
      const input = el("input");
      input.type = "checkbox";
      input.id = "f_" + field.key;
      sw.appendChild(input);
      sw.appendChild(el("span", "slider"));
      const name = el("label", "tname", { for: "f_" + field.key });
      name.textContent = field.label;
      row.appendChild(sw);
      row.appendChild(name);
      const hint = help(field.tip);
      if (hint) row.appendChild(hint);
      host.appendChild(row);
      continue;
    }

    const wrap = el("div", "field");
    if (field.full) wrap.style.gridColumn = "1/-1";
    const label = el("label", "flabel", { for: "f_" + field.key });
    const text = el("span");
    text.textContent = field.label;
    label.appendChild(text);
    const hint = help(field.tip);
    if (hint) label.appendChild(hint);
    wrap.appendChild(label);

    if (field.type === "select") {
      const select = el("select");
      for (const [value, text2] of field.options ?? []) {
        const option = el("option");
        option.value = value;
        option.textContent = text2;
        select.appendChild(option);
      }
      select.id = "f_" + field.key;
      wrap.appendChild(select);
    } else {
      const input = el("input");
      input.type = field.type === "number" ? "number"
        : field.type === "password" ? "password"
        : field.type === "url" ? "url" : "text";
      if (field.placeholder) input.placeholder = field.placeholder;
      if (field.step != null) input.step = String(field.step);
      if (field.min != null) input.min = String(field.min);
      input.id = "f_" + field.key;
      wrap.appendChild(input);
    }

    host.appendChild(wrap);
  }

  controls.appendChild(sec);
}

// valores iniciais = padrões
function setInitial(): void {
  for (const group of GROUPS) {
    for (const field of group.fields) {
      const node = document.getElementById("f_" + field.key) as HTMLInputElement | HTMLSelectElement | null;
      if (!node) continue;
      if (field.key === "__base") { node.value = VIEWER_BASE; continue; }
      if (field.key === "__enc") { node.value = "direct"; continue; }
      if (field.key === "u") { node.value = INITIAL_URL; continue; }
      const def = DEFAULTS[field.key];
      if (isToggle(group, field)) {
        (node as HTMLInputElement).checked = !!def;
      } else if (field.type === "number") {
        node.value = field.key === "zoom" ? "" : def == null ? "" : String(def);
      } else if (field.type === "select") {
        node.value = String(def);
      } else {
        node.value = def == null ? "" : String(def);
      }
    }
  }
}
setInitial();

// --------------------------------------------------------------------------
// coleta e montagem do link
// --------------------------------------------------------------------------

function collect(): Record<string, ConfigValue> {
  const cfg: Record<string, ConfigValue> = { ...DEFAULTS };
  for (const group of GROUPS) {
    for (const field of group.fields) {
      if (field.gen) continue;
      const node = document.getElementById("f_" + field.key) as HTMLInputElement | HTMLSelectElement | null;
      if (!node) continue;
      if (isToggle(group, field)) {
        cfg[field.key] = (node as HTMLInputElement).checked;
      } else if (field.type === "number") {
        const raw = node.value.trim();
        if (raw === "") {
          cfg[field.key] = field.key === "zoom" ? null : DEFAULTS[field.key];
        } else {
          const n = parseFloat(raw);
          cfg[field.key] = isFinite(n) ? n : DEFAULTS[field.key];
        }
        if (field.key === "page") cfg[field.key] = Math.max(1, Math.floor(Number(cfg[field.key]) || 1));
      } else if (field.type === "select") {
        cfg[field.key] = field.key === "rotate" ? parseInt(node.value, 10) : node.value;
      } else if (field.key === "origins") {
        cfg[field.key] = node.value
          .split(/[\n,]+/)
          .map((item) => item.trim())
          .filter(Boolean);
      } else {
        cfg[field.key] = node.value; // text/url/password
      }
    }
  }
  return cfg;
}

function eq(a: ConfigValue, b: ConfigValue): boolean {
  if (a === b) return true;
  if (a == null && b == null) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, index) => value === b[index]);
  }
  return false;
}

function b64url(str: string): string {
  const b = btoa(unescape(encodeURIComponent(str)));
  return b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// inverte por ponto de código (mesma semântica do reverseString do visualizador)
function rev(str: string): string {
  return Array.from(str).reverse().join("");
}

// Cada codificador produz um valor que o visualizador reconhece automaticamente.
// O rótulo mostrado ao usuário descreve os passos de DECODIFICAÇÃO (ver config.ts).
const ENCODERS: Record<Encoding, (json: string) => string> = {
  direct: (json) => json, //                              "JSON direto"
  rev: (json) => rev(json), //                            "JSON invertido"
  b64: (json) => b64url(json), //                         "Base64 + JSON"
  revb64: (json) => rev(b64url(json)), //                 "invertido + Base64 + JSON"  (= base64(json)[::-1])
  b64rev: (json) => b64url(rev(json)), //                 "Base64 + invertido + JSON"  (= base64(json[::-1]))
};

// Atributos do iframe de incorporação. Mantidos aqui para o embed gerado ficar
// consistente com o que se recomenda colar no site que embute o visualizador.
const EMBED_STYLE =
  "width:100%;min-height:1200px;height:1200px;border:0;box-shadow:0 .125rem .25rem rgba(0,0,0,.075)";
const EMBED_ALLOW =
  "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen";

interface Outputs {
  link: string; // URL para compartilhar
  json: string; // payload legível (o que é codificado em `p`)
  embed: string; // snippet <iframe> pronto para colar
}

function buildOutputs(): Outputs {
  const empty: Outputs = { link: "", json: "", embed: "" };
  const cfg = collect();
  const base = byId<HTMLInputElement>("f___base").value.trim() || VIEWER_BASE;
  const enc = byId<HTMLSelectElement>("f___enc").value as Encoding;
  const u = String(cfg.u ?? "").trim();
  if (!u) return empty;

  // Monta o payload só com o que difere do padrão (u sempre incluído). O link
  // usa sempre o parâmetro `p` no formato escolhido — assim o "Formato do
  // parâmetro" selecionado é refletido mesmo sem alterar nenhuma outra opção.
  const payload: Record<string, ConfigValue> = { u };
  for (const k in DEFAULTS) {
    if (k === "u") continue;
    if (!eq(cfg[k], DEFAULTS[k])) payload[k] = cfg[k];
  }
  // `directaccess` só faz sentido com domínios cadastrados; sem `origins` o
  // viewer libera tudo, então não incluímos o flag para não gerar link enganoso.
  if (!("origins" in payload)) delete payload.directaccess;

  const link = base + "?p=" + encodeURIComponent(ENCODERS[enc](JSON.stringify(payload)));
  const embed =
    `<iframe src="${link}" style="${EMBED_STYLE}"` +
    ` loading="lazy" frameborder="0" allow="${EMBED_ALLOW}" allowfullscreen></iframe>`;
  return { link, json: JSON.stringify(payload, null, 2), embed };
}

// --------------------------------------------------------------------------
// atualização da pré-visualização
// --------------------------------------------------------------------------

const linkInput = byId<HTMLInputElement>("link");
const jsonBox = byId<HTMLTextAreaElement>("json");
const embedBox = byId<HTMLTextAreaElement>("embed");
const frame = byId<HTMLIFrameElement>("frame");
const placeholder = byId<HTMLElement>("placeholder");
const openBtn = byId<HTMLButtonElement>("open");
let frameTimer = 0;
let lastFrameSrc = "";

function refresh(): void {
  const { link, json, embed } = buildOutputs();
  linkInput.value = link;
  jsonBox.value = json;
  embedBox.value = embed;
  openBtn.disabled = !link;

  // iframe com debounce para não recarregar a cada tecla
  clearTimeout(frameTimer);
  frameTimer = window.setTimeout(() => {
    if (!link) {
      placeholder.hidden = false;
      frame.removeAttribute("src");
      lastFrameSrc = "";
      return;
    }
    if (link !== lastFrameSrc) {
      frame.src = link;
      lastFrameSrc = link;
      keepScroll();
    }
    placeholder.hidden = true;
  }, 400);
}

// O visualizador chama scrollIntoView ao carregar; como o iframe é mesma-origem
// isso rola a página-pai. Preservamos e restauramos a posição por um curto período.
let keepTimer = 0;
function keepScroll(): void {
  const x = window.scrollX;
  const y = window.scrollY;
  clearInterval(keepTimer);
  const restore = (): void => window.scrollTo(x, y);
  let n = 0;
  keepTimer = window.setInterval(() => {
    restore();
    if (++n > 16) clearInterval(keepTimer);
  }, 50);
  frame.addEventListener("load", restore, { once: true });
}

controls.addEventListener("input", refresh);
controls.addEventListener("change", refresh);

// copiar (link, embed e JSON compartilham a mesma lógica)
function fallbackCopy(value: string): void {
  const ta = el("textarea");
  ta.value = value;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  document.body.removeChild(ta);
}

function attachCopy(btnId: string, feedbackId: string, getValue: () => string): void {
  const btn = byId<HTMLButtonElement>(btnId);
  const feedback = byId<HTMLElement>(feedbackId);
  btn.addEventListener("click", () => {
    const value = getValue();
    if (!value) return;
    const ok = (): void => {
      feedback.classList.add("show");
      setTimeout(() => feedback.classList.remove("show"), 1600);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(value).then(ok, () => {
        fallbackCopy(value);
        ok();
      });
    } else {
      fallbackCopy(value);
      ok();
    }
  });
}

attachCopy("copy", "copied", () => linkInput.value);
attachCopy("copyEmbed", "embedCopied", () => embedBox.value);
attachCopy("copyJson", "jsonCopied", () => jsonBox.value);

openBtn.addEventListener("click", () => {
  const value = linkInput.value;
  if (value) window.open(value, "_blank", "noopener");
});

refresh();
