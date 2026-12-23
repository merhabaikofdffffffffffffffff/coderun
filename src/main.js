import JSZip from "jszip";
import React from "react";
import { createRoot } from "react-dom/client";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import LZString from "lz-string";
import CodeEditor from "./code-editor.jsx";
import "@xterm/xterm/css/xterm.css";
import "./styles.css";
import { initExtensions } from "./extensions.js";

const PISTON_URL = import.meta.env.VITE_PISTON_API_URL || "https://emkc.org/api/v2/piston/execute";
const PISTON_RUNTIMES = {
  Python: { language: "python", version: "3.10.0", filename: "main.py" },
  "C++": { language: "c++", version: "10.2.0", filename: "main.cpp" },
  Java: { language: "java", version: "15.0.2", filename: "Main.java" },
  Go: { language: "go", version: "1.16.2", filename: "main.go" },
  TypeScript: { language: "typescript", version: "5.0.3", filename: "main.ts" }
};

const languages = [
  "Python","Java","C","C++","C#","JavaScript","TypeScript","Go","Rust","Swift","Kotlin","PHP","Ruby","Assembly","Makine kodu (Binary)",
  "HTML","CSS","XML","JSON","YAML","Markdown","SQL","PL/SQL","T-SQL","GraphQL",
  "BCD (8421, 2421, 5211)","Gray kodu","Excess-3","Binary (İkili)","Octal (Sekizli)","Decimal (Onlu)",
  "Hexadecimal (Onaltılı)","ASCII","EBCDIC","Unicode (UTF-8, UTF-16, UTF-32)","ISO-8859-9","Parity (Eşlik biti)",
  "Checksum","CRC","Hamming kodu","Reed-Solomon","Huffman kodu","EAN-13 / EAN-8","UPC-A / UPC-E",
  "Code 39","Code 128","ITF-14","QR Kod","Data Matrix","PDF417","Aztec","HTTP durum kodları",
  "Sistem hata ve çıkış kodları","USSD / GSM servis kodları","DNS / SMTP yanıt kodları","OTP / 2FA kodları",
  "PIN / PUK","API Key / Token","Hash kodları (SHA-256, MD5)","Mors kodu","Braille alfabesi",
  "NATO fonetik alfabesi","Telefon ülke ve alan kodları","Posta kodları","Havalimanı kodları (IATA, ICAO)",
  "Para birimi kodları (ISO 4217)","Ülke kodları (ISO 3166)","Finansal kodlar (IBAN, SWIFT, ISIN)",
  "Ürün ve yayın kodları (SKU, GTIN, ISBN, ISSN)","Hastalık ve faaliyet kodları (ICD-10, NACE)"
];

const starterFiles = [
  { name: "index.html", language: "HTML", content: `<!doctype html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CodeRun</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main class="card">
    <div class="badge">CodeRun</div>
    <h1>Kodunu çalıştır.</h1>
    <p>Dosya ekle, dil seç ve sonucu anında görüntüle.</p>
    <button id="hello">Merhaba</button>
  </main>
  <script src="script.js"></script>
</body>
</html>` },
  { name: "style.css", language: "CSS", content: `* { box-sizing: border-box; }
body {
  min-height: 100vh;
  margin: 0;
  display: grid;
  place-items: center;
  background: #0b0c0f;
  color: #f4f5f7;
  font-family: Inter, sans-serif;
}
.card {
  width: min(520px, calc(100% - 40px));
  text-align: center;
  padding: 48px;
  border: 1px solid #292c32;
  border-radius: 18px;
  background: #111318;
  box-shadow: 0 24px 80px rgba(0,0,0,.35);
}
.badge {
  display: inline-block;
  margin-bottom: 10px;
  color: #a7ef45;
  font-size: 12px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 2px;
}
h1 { margin: 8px 0 12px; font-size: 42px; }
p { color: #9da3ad; }
button {
  margin-top: 18px;
  border: 0;
  border-radius: 8px;
  padding: 12px 18px;
  background: #a7ef45;
  color: #111;
  font-weight: 800;
  cursor: pointer;
}
` },
  { name: "script.js", language: "JavaScript", content: `const button = document.querySelector("#hello");

button.addEventListener("click", () => {
  button.textContent = "Merhaba, CodeRun!";
});` }
];

const state = {
  files: [...starterFiles],
  activeFile: "index.html",
  openTabs: ["index.html"]
};

const SAVE_KEY = "coderun.workspace";
function loadSharedProject() {
  const match = window.location.hash.match(/^#project=(.+)$/);
  if (!match) return false;
  try {
    const shared = JSON.parse(LZString.decompressFromEncodedURIComponent(match[1]));
    if (!Array.isArray(shared.files) || !shared.files.length) return false;
    state.files = shared.files.filter(file =>
      typeof file.name === "string" && typeof file.content === "string" && typeof file.language === "string"
    );
    state.openTabs = Array.isArray(shared.openTabs)
      ? shared.openTabs.filter(name => state.files.some(file => file.name === name))
      : [];
    state.activeFile = state.files.some(file => file.name === shared.activeFile)
      ? shared.activeFile
      : state.files[0]?.name;
    return state.files.length > 0;
  } catch {
    return false;
  }
}
const loadedFromShare = loadSharedProject();
if (!loadedFromShare) {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (saved?.files?.length) Object.assign(state, saved);
  } catch {}
}
function save() {
  try {
    const { files, activeFile, openTabs } = state;
    localStorage.setItem(SAVE_KEY, JSON.stringify({ files, activeFile, openTabs }));
  } catch {}
}
window.addEventListener("beforeunload", save);

const el = {
  editor: document.querySelector("#codeEditor"),
  monacoMount: document.querySelector("#monacoMount"),
  fileTree: document.querySelector("#fileTree"),
  tabbar: document.querySelector("#tabbar"),
  languageButton: document.querySelector("#languageButton"),
  languageMenu: document.querySelector("#languageMenu"),
  languageLabel: document.querySelector("#languageLabel"),
  previewFrame: document.querySelector("#previewFrame"),
  previewPane: document.querySelector("#previewPane"),
  terminal: document.querySelector("#terminal"),
  terminalOutput: document.querySelector("#terminalOutput"),
  shareButton: document.querySelector("#shareButton")
};

const editorRoot = createRoot(el.monacoMount);
let monacoEditor;
let monaco;
let editorTheme = "vs-dark";
let editorWordWrap = "off";
let editorAutoClosing = false;
let editorAutoIndent = false;
let terminal;
const fitAddon = new FitAddon();

function writeTerminal(text, newline = true) {
  const safeText = String(text)
    .replace(/\x1B\](?:[^\x07]|\x07?)*?(?:\x07|\x1B\\)/g, "")
    .replace(/\x1B(?!\[[0-9;]*m)/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001A\u001C-\u001F]/g, "");
  if (newline) terminal.writeln(safeText);
  else terminal.write(safeText);
}

function clearTerminal() {
  terminal.clear();
}

function terminalNewline() {
  terminal.write("\r\n");
}

function renderEditor() {
  const file = getFile(state.activeFile);
  editorRoot.render(React.createElement(CodeEditor, {
    file,
    shadowEditor: el.editor,
    onChange: value => {
        const active = getFile(state.activeFile);
        if (!active || active.content === value) return;
        active.content = value;
        el.editor.value = value;
        el.editor.dispatchEvent(new Event("input"));
        save();
    },
    onMount: (editor, monacoApi) => {
        monacoEditor = editor;
        monaco = monacoApi;
      const themeName = editorTheme === "light"
        ? "vs"
        : editorTheme === "dracula" || editorTheme === "monokai"
          ? `coderun-${editorTheme}`
          : "vs-dark";
      monaco.editor.setTheme(themeName);
      editor.updateOptions({
        wordWrap: editorWordWrap,
        autoClosingBrackets: editorAutoClosing ? "always" : "never",
        autoClosingQuotes: editorAutoClosing ? "always" : "never",
        autoIndent: editorAutoIndent ? "full" : "none"
      });
    },
    onSelectionChange: (start, end) => {
        el.editor.setSelectionRange(start, end);
        el.editor.dispatchEvent(new Event("keyup"));
    }
  }));
}

terminal = new Terminal({
  convertEol: true,
  disableStdin: true,
  fontFamily: '"SFMono-Regular", Consolas, "Liberation Mono", monospace',
  fontSize: 12,
  theme: {
    background: "#090a0c",
    foreground: "#b9bec7",
    cursor: "#a7ef45",
    selectionBackground: "#414650"
  }
});
terminal.loadAddon(fitAddon);
terminal.open(el.terminalOutput);
fitAddon.fit();
new ResizeObserver(() => fitAddon.fit()).observe(el.terminalOutput);
writeTerminal("coderun$ Çalıştırmaya hazır");

function extensionLanguage(name) {
  const ext = name.split(".").pop()?.toLowerCase();
  return {
    js: "JavaScript", ts: "TypeScript", py: "Python", java: "Java", c: "C", cpp: "C++",
    cs: "C#", go: "Go", rs: "Rust", swift: "Swift", kt: "Kotlin", php: "PHP", rb: "Ruby",
    html: "HTML", htm: "HTML", css: "CSS", xml: "XML", json: "JSON", yaml: "YAML", yml: "YAML",
    md: "Markdown", sql: "SQL", graphql: "GraphQL", asm: "Assembly"
  }[ext] || "Text";
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, char => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;" })[char]);
}

function getFile(name) {
  return state.files.find(file => file.name === name);
}

function addFilesToWorkspace(files) {
  for (const file of files) {
    const existingIndex = state.files.findIndex(existing => existing.name === file.name);
    if (existingIndex === -1) {
      state.files.push(file);
    } else {
      state.files[existingIndex] = file;
    }
  }
}

function renderFiles() {
  el.fileTree.innerHTML = state.files.map(file => `
    <button class="file-item ${file.name === state.activeFile ? "active" : ""}" data-file="${escapeHtml(file.name)}">
      <span class="file-icon">${escapeHtml(file.name.split(".").pop()?.slice(0,2).toUpperCase() || "TXT")}</span>
      <span>${escapeHtml(file.name)}</span>
    </button>
  `).join("");
  el.fileTree.querySelectorAll(".file-item").forEach(button => {
    button.addEventListener("click", () => openFile(button.dataset.file));
  });
}

function renderTabs() {
  el.tabbar.innerHTML = state.openTabs.map(name => `
    <button class="tab ${name === state.activeFile ? "active" : ""}" data-file="${escapeHtml(name)}">
      <span>${escapeHtml(name)}</span>
      <span class="tab-close" data-close="${escapeHtml(name)}">×</span>
    </button>
  `).join("");
  el.tabbar.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", event => {
      if (event.target.dataset.close) {
        closeTab(event.target.dataset.close);
      } else {
        openFile(tab.dataset.file);
      }
    });
  });
}

function openFile(name) {
  const file = getFile(name);
  if (!file) return;
  state.activeFile = name;
  if (!state.openTabs.includes(name)) state.openTabs.push(name);
  el.editor.value = file.content;
  el.editor.setSelectionRange(0, 0);
  el.languageLabel.textContent = file.language;
  renderEditor();
  renderFiles();
  renderTabs();
  save();
}

function closeTab(name) {
  state.openTabs = state.openTabs.filter(tab => tab !== name);
  if (state.openTabs.length === 0) {
    state.activeFile = "";
    el.editor.value = "";
    renderEditor();
  } else if (state.activeFile === name) {
    openFile(state.openTabs[state.openTabs.length - 1]);
  }
  renderTabs();
  renderFiles();
  save();
}

el.editor.addEventListener("input", () => {
  const file = getFile(state.activeFile);
  if (!file) return;
  file.content = el.editor.value;
  if (monacoEditor && monacoEditor.getValue() !== el.editor.value) {
    monacoEditor.setValue(el.editor.value);
    const model = monacoEditor.getModel();
    if (model) {
      const start = model.getPositionAt(el.editor.selectionStart);
      const end = model.getPositionAt(el.editor.selectionEnd);
      monacoEditor.setSelection({
        startLineNumber: start.lineNumber,
        startColumn: start.column,
        endLineNumber: end.lineNumber,
        endColumn: end.column
      });
    }
    monacoEditor.focus();
  }
  save();
});

el.languageMenu.innerHTML = languages.map(language => `
  <button class="language-option" data-language="${escapeHtml(language)}">
    <span class="language-dot"></span><span>${escapeHtml(language)}</span>
  </button>
`).join("");

el.languageButton.addEventListener("click", event => {
  event.stopPropagation();
  el.languageMenu.classList.toggle("open");
});
el.languageMenu.addEventListener("click", event => {
  const option = event.target.closest(".language-option");
  if (!option) return;
  el.languageLabel.textContent = option.dataset.language;
  const file = getFile(state.activeFile);
  if (file) {
    file.language = option.dataset.language;
    renderEditor();
    save();
  }
  el.languageMenu.classList.remove("open");
});
document.addEventListener("click", () => el.languageMenu.classList.remove("open"));

function shareWorkspace() {
  const project = JSON.stringify({
    files: state.files,
    activeFile: state.activeFile,
    openTabs: state.openTabs
  });
  const encoded = LZString.compressToEncodedURIComponent(project);
  if (!encoded) throw new Error("Proje bağlantısı sıkıştırılamadı.");
  const shareUrl = new URL(window.location.href);
  shareUrl.hash = `project=${encoded}`;
  return shareUrl.toString();
}

el.shareButton.addEventListener("click", async () => {
  try {
    const url = shareWorkspace();
    await navigator.clipboard.writeText(url);
    writeTerminal("coderun$ Proje bağlantısı panoya kopyalandı.");
  } catch (error) {
    writeTerminal(`Paylaşım bağlantısı kopyalanamadı: ${error.message}`);
  }
});

const consoleBridge = `<script>(()=>{const send=(t,a)=>parent.postMessage({coderun:t,text:a.map(v=>{try{return typeof v==="object"?JSON.stringify(v):String(v)}catch{return String(v)}}).join(" ")},"*");["log","info","warn","error"].forEach(k=>{const o=console[k];console[k]=(...a)=>{send(k,a);o.apply(console,a)}});addEventListener("error",e=>send("error",[e.message]));addEventListener("unhandledrejection",e=>send("error",[e.reason]))})()<\/script>`;

function buildPreview() {
  const active = getFile(state.activeFile);
  const htmlFile = active?.language === "HTML" ? active
    : state.files.find(f => /(^|\/)index\.html$/i.test(f.name));
  const safeJs = code => code.replace(/<\/script/gi, "<\\/script");
  if (active?.language === "JavaScript" && !htmlFile) return `${consoleBridge}<script>${safeJs(active.content)}<\/script>`;
  if (htmlFile) {
    const dir = htmlFile.name.slice(0, htmlFile.name.lastIndexOf("/") + 1);
    const find = ref => getFile(dir + ref.replace(/^\.\//, ""));
    // Fonksiyonla değiştirme: içerikteki $& gibi diziler bozulmasın
    const html = htmlFile.content
      .replace(/<link\b[^>]*?href=["']([^"']+\.css)["'][^>]*>/gi, (tag, ref) => find(ref) ? `<style>${find(ref).content}</style>` : tag)
      .replace(/<script\b[^>]*?src=["']([^"']+\.js)["'][^>]*>\s*<\/script>/gi, (tag, ref) => find(ref) ? `<script${/type=["']module/i.test(tag) ? ' type="module"' : ""}>${safeJs(find(ref).content)}<\/script>` : tag);
    return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + consoleBridge) : consoleBridge + html;
  }
  if (active?.language === "CSS") return `<style>${active.content}</style><main style="padding:32px;font-family:sans-serif"><h2>CSS Önizleme</h2></main>`;
  if (active?.language === "Markdown") return `<pre style="padding:24px;font-family:monospace;white-space:pre-wrap">${escapeHtml(active.content)}</pre>`;
  return `<pre style="padding:24px;font-family:monospace;white-space:pre-wrap">${escapeHtml(active?.content || "Önizleme bulunamadı.")}</pre>`;
}

window.addEventListener("message", event => {
  if (event.source !== el.previewFrame.contentWindow || !event.data?.coderun) return;
  writeTerminal(`${event.data.coderun}: ${String(event.data.text)}`);
});

function showTerminal() {
  el.terminal.style.display = "";
  document.querySelector(".editor-pane").style.gridTemplateRows = "";
}

async function runWithPiston(file, language) {
  const runtime = PISTON_RUNTIMES[language];
  if (!runtime) {
    throw new Error(`${language} için Piston çalıştırma desteği yapılandırılmamış.`);
  }
  const runButton = document.querySelector("#runButton");
  runButton.disabled = true;
  runButton.setAttribute("aria-busy", "true");
  clearTerminal();
  writeTerminal(`coderun$ ${language} çalıştırılıyor...`);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 30_000);
  try {
    writeTerminal("Kaynak kod Piston API'ye gönderiliyor.");
    const response = await fetch(PISTON_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        language: runtime.language,
        version: runtime.version,
        files: [{ name: runtime.filename, content: file.content }],
        stdin: "",
        args: [],
        run_timeout: 10_000,
        compile_timeout: 10_000
      })
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.message || `Piston API HTTP ${response.status}`);
    }

    if (result.compile?.output) {
      writeTerminal(result.compile.output, false);
      if (!result.compile.output.endsWith("\n")) terminalNewline();
    }
    if (result.compile && result.compile.code != null && result.compile.code !== 0) {
      writeTerminal(`Derleme başarısız (çıkış kodu ${result.compile.code}).`);
      return;
    }
    const output = result.run?.output || "";
    if (output) {
      writeTerminal(output, false);
      if (!output.endsWith("\n")) terminalNewline();
    }
    if (!output && result.run?.stderr) writeTerminal(result.run.stderr, false);
    writeTerminal(`İşlem tamamlandı · çıkış kodu ${result.run?.code ?? "bilinmiyor"}`);
  } catch (error) {
    const message = error.name === "AbortError"
      ? "Piston isteği zaman aşımına uğradı."
      : error.message || "Piston servisine bağlanılamadı.";
    writeTerminal(`Hata: ${message}`);
  } finally {
    window.clearTimeout(timeout);
    runButton.disabled = false;
    runButton.removeAttribute("aria-busy");
  }
}

async function runCode() {
  showTerminal();
  const file = getFile(state.activeFile);
  const language = file?.language || el.languageLabel.textContent;
  if (!file) {
    writeTerminal("Çalıştırılacak dosya seçili değil.");
    return;
  }
  if (PISTON_RUNTIMES[language]) {
    await runWithPiston(file, language);
  } else {
    clearTerminal();
    el.previewFrame.srcdoc = buildPreview();
    writeTerminal(`coderun$ ${language} önizlemesi yenilendi.`);
  }
}

document.querySelector("#runButton").addEventListener("click", runCode);
document.querySelector("#refreshPreview").addEventListener("click", () => {
  el.previewFrame.srcdoc = buildPreview();
});
document.querySelector("#fullscreenPreview").addEventListener("click", () => {
  el.previewPane.classList.toggle("fullscreen");
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") el.previewPane.classList.remove("fullscreen");
});

document.querySelector("#terminalClose").addEventListener("click", () => {
  el.terminal.style.display = "none";
  document.querySelector(".editor-pane").style.gridTemplateRows = "44px minmax(200px, 1fr) 0";
});

document.querySelector("#openFilesButton").addEventListener("click", () => document.querySelector("#fileInput").click());
document.querySelector("#openZipButton").addEventListener("click", () => document.querySelector("#zipInput").click());

const dropOverlay = document.createElement("div");
dropOverlay.className = "drop-overlay";
dropOverlay.textContent = "Dosyaları buraya bırak";
document.body.appendChild(dropOverlay);

let dragDepth = 0;
document.addEventListener("dragenter", event => {
  event.preventDefault();
  dragDepth++;
  dropOverlay.classList.add("open");
});
document.addEventListener("dragover", event => event.preventDefault());
document.addEventListener("dragleave", event => {
  event.preventDefault();
  dragDepth--;
  if (dragDepth <= 0) {
    dragDepth = 0;
    dropOverlay.classList.remove("open");
  }
});

async function importZip(file, replace = false) {
  const zip = await JSZip.loadAsync(file);
  const imported = [];
  for (const [path, entry] of Object.entries(zip.files)) {
    if (entry.dir || /__MACOSX|(^|\/)(node_modules|\.git)\//.test(path)) continue;
    if (/\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|eot|zip|exe|mp[34])$/i.test(path)) continue;
    imported.push({ name: path, language: extensionLanguage(path), content: await entry.async("text") });
  }
  if (!imported.length) return;
  if (replace) {
    state.files = imported;
    state.openTabs = [];
  } else {
    addFilesToWorkspace(imported);
  }
  openFile(imported[0].name);
}

document.addEventListener("drop", async event => {
  event.preventDefault();
  dragDepth = 0;
  dropOverlay.classList.remove("open");

  const droppedFiles = [...(event.dataTransfer?.files || [])];
  if (!droppedFiles.length) return;

  if (droppedFiles.length === 1 && droppedFiles[0].name.toLowerCase().endsWith(".zip")) {
    try {
      await importZip(droppedFiles[0]);
    } catch {
      writeTerminal("ZIP açılamadı.");
      return;
    }
    writeTerminal("ZIP açıldı; dosyalar çalışma alanına yüklendi.");
    return;
  }

  const imported = [];
  for (const file of droppedFiles) {
    imported.push({
      name: file.name,
      language: extensionLanguage(file.name),
      content: await file.text()
    });
  }
  if (imported.length) {
    addFilesToWorkspace(imported);
    openFile(imported[0].name);
    writeTerminal(`${imported.length} dosya eklendi.`);
  }
});

document.querySelector("#fileInput").addEventListener("change", async event => {
  const selectedFiles = [...event.target.files];
  const imported = await Promise.all(selectedFiles.map(async file => ({
    name: file.name,
    language: extensionLanguage(file.name),
    content: await file.text()
  })));
  if (imported.length) {
    addFilesToWorkspace(imported);
    openFile(imported[0].name);
    writeTerminal(`${imported.length} dosya eklendi.`);
  }
  event.target.value = "";
});

document.querySelector("#zipInput").addEventListener("change", async event => {
  const zipFile = event.target.files[0];
  if (!zipFile) return;
  try {
    await importZip(zipFile, true);
  } catch {
    writeTerminal("ZIP açılamadı: dosya bozuk veya desteklenmiyor.");
  }
  event.target.value = "";
});

document.querySelector("#newFileButton").addEventListener("click", () => {
  const name = window.prompt("Dosya adı", "untitled.txt");
  if (!name) return;
  if (getFile(name)) return openFile(name);
  state.files.push({ name, language: extensionLanguage(name), content: "" });
  openFile(name);
});

initExtensions({
  files: () => state.files,
  language: () => getFile(state.activeFile)?.language,
  refresh: () => { el.previewFrame.srcdoc = buildPreview(); },
  log: text => { showTerminal(); clearTerminal(); writeTerminal(text); },
  setTheme: theme => {
    editorTheme = theme;
    const themeName = theme === "light"
      ? "vs"
      : theme === "dracula" || theme === "monokai"
        ? `coderun-${theme}`
        : "vs-dark";
    monaco?.editor.setTheme(themeName);
  },
  setWordWrap: enabled => {
    editorWordWrap = enabled ? "on" : "off";
    monacoEditor?.updateOptions({ wordWrap: editorWordWrap });
  },
  setAutoClosing: enabled => {
    editorAutoClosing = enabled;
    monacoEditor?.updateOptions({
      autoClosingBrackets: enabled ? "always" : "never",
      autoClosingQuotes: enabled ? "always" : "never"
    });
  },
  setAutoIndent: enabled => {
    editorAutoIndent = enabled;
    monacoEditor?.updateOptions({ autoIndent: enabled ? "full" : "none" });
  },
  download: async () => {
    const zip = new JSZip();
    state.files.forEach(file => zip.file(file.name, file.content));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(await zip.generateAsync({ type: "blob" }));
    link.download = "coderun.zip";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
});

openFile(getFile(state.activeFile) ? state.activeFile : state.files[0].name);
el.previewFrame.srcdoc = buildPreview();
