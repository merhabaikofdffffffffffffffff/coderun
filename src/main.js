import JSZip from "jszip";
import React from "react";
import { createRoot } from "react-dom/client";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import LZString from "lz-string";
import MarkdownIt from "markdown-it";
import DOMPurify from "dompurify";
import CodeEditor from "./code-editor.jsx";
import { formatCode } from "./formatting.js";
import {
  analyzeImagePixels,
  buildImageHtml,
  clusterOcrWords,
  filterReliableOcrWords,
  filterReliableOcrLines,
  isIconImage,
  maskOcrTextForVector,
  normalizePaddleOcrItems,
  preparePotraceCanvas,
  traceImageSvg
} from "./image-to-html.js";
import { resolveProjectPath } from "./project-preview.js";
import "@vscode/codicons/dist/codicon.css";
import "@xterm/xterm/css/xterm.css";
import "./styles.css";
import { initExtensions } from "./extensions.js";
import { detectLanguage } from "./language-detection.js";

const PISTON_URL = import.meta.env.VITE_PISTON_API_URL || "https://emkc.org/api/v2/piston/execute";
const VITEST_VERSION = "5.1.2";
const markdownRenderer = new MarkdownIt({ html: false, linkify: true, breaks: true });
let potraceModulePromise;
const PISTON_RUNTIMES = {
  Python: { language: "python", version: "3.10.0", filename: "main.py" },
  C: { language: "c", version: "10.2.0", filename: "main.c" },
  "C++": { language: "c++", version: "10.2.0", filename: "main.cpp" },
  "C#": { language: "csharp", version: "6.12.0", filename: "main.cs" },
  Java: { language: "java", version: "15.0.2", filename: "Main.java" },
  Go: { language: "go", version: "1.16.2", filename: "main.go" },
  Rust: { language: "rust", version: "1.68.2", filename: "main.rs" },
  TypeScript: { language: "typescript", version: "5.0.3", filename: "main.ts" },
  Swift: { language: "swift", version: "5.3.3", filename: "main.swift" },
  Kotlin: { language: "kotlin", version: "1.8.20", filename: "main.kt" },
  PHP: { language: "php", version: "8.2.3", filename: "main.php" },
  Ruby: { language: "ruby", version: "3.0.1", filename: "main.rb" },
  Assembly: { language: "nasm", version: "2.15.5", filename: "main.asm" },
  Bash: { language: "bash", version: "5.2.0", filename: "main.sh" },
  Brainfuck: { language: "brainfuck", version: "2.7.3", filename: "main.bf" },
  Clojure: { language: "clojure", version: "1.10.3", filename: "main.clj" },
  COBOL: { language: "cobol", version: "3.1.2", filename: "main.cob" },
  CoffeeScript: { language: "coffeescript", version: "2.5.1", filename: "main.coffee" },
  Crystal: { language: "crystal", version: "0.36.1", filename: "main.cr" },
  Dart: { language: "dart", version: "2.19.6", filename: "main.dart" },
  Elixir: { language: "elixir", version: "1.11.3", filename: "main.exs" },
  Erlang: { language: "erlang", version: "23.0.0", filename: "main.erl" },
  Fortran: { language: "fortran", version: "10.2.0", filename: "main.f90" },
  "F#": { language: "fsharp.net", version: "5.0.201", filename: "main.fs" },
  "Visual Basic": { language: "basic.net", version: "5.0.201", filename: "main.vb" },
  "D": { language: "d", version: "10.2.0", filename: "main.d" },
  "CJam": { language: "cjam", version: "0.6.5", filename: "main.cjam" },
  Groovy: { language: "groovy", version: "3.0.7", filename: "main.groovy" },
  Haskell: { language: "haskell", version: "9.0.1", filename: "main.hs" },
  Julia: { language: "julia", version: "1.8.5", filename: "main.jl" },
  Lua: { language: "lua", version: "5.4.4", filename: "main.lua" },
  Nim: { language: "nim", version: "1.6.2", filename: "main.nim" },
  OCaml: { language: "ocaml", version: "4.12.0", filename: "main.ml" },
  Octave: { language: "octave", version: "8.1.0", filename: "main.m" },
  Pascal: { language: "pascal", version: "3.2.2", filename: "main.pas" },
  Perl: { language: "perl", version: "5.36.0", filename: "main.pl" },
  Prolog: { language: "prolog", version: "8.2.4", filename: "main.pl" },
  PowerShell: { language: "powershell", version: "7.1.4", filename: "main.ps1" },
  R: { language: "rscript", version: "4.1.1", filename: "main.r" },
  Scala: { language: "scala", version: "3.2.2", filename: "main.scala" },
  SQL: { language: "sqlite3", version: "3.36.0", filename: "main.sql" }
};

const languages = [
  "ZIP Projesi","Python","Java","C","C++","C#","JavaScript","TypeScript","Go","Rust","Swift","Kotlin","PHP","Ruby","Assembly",
  "Bash","Brainfuck","Clojure","COBOL","CoffeeScript","Crystal","Dart","Elixir","Erlang","Fortran","F#","Visual Basic","D","CJam","Groovy","Haskell","Julia","Lua","Nim","OCaml","Octave","Pascal","Perl","Prolog","PowerShell","R","Scala",
  "Makine kodu (Binary)",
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

const detectedLanguageNames = {
  asm: "Assembly", bat: "C", c: "C", cpp: "C++", cs: "C#", csharp: "C#", css: "CSS",
  go: "Go", graphql: "GraphQL", h: "C", html: "HTML", java: "Java",
  javascript: "JavaScript", json: "JSON", kotlin: "Kotlin", markdown: "Markdown",
  php: "PHP", py: "Python", python: "Python", rb: "Ruby", rs: "Rust", rust: "Rust",
  sql: "SQL", swift: "Swift", ts: "TypeScript", typescript: "TypeScript",
  xml: "XML", yaml: "YAML"
};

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
    if (Array.isArray(saved?.files)) Object.assign(state, saved);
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
  shareButton: document.querySelector("#shareButton"),
  projectModal: document.querySelector("#projectModal"),
  projectDropzone: document.querySelector("#projectDropzone"),
  projectQueue: document.querySelector("#projectQueue"),
  projectQueueSummary: document.querySelector("#projectQueueSummary"),
  projectRunButton: document.querySelector("#loadAndRunProjectButton"),
  clearProjectQueueButton: document.querySelector("#clearProjectQueueButton"),
  deleteConfirmModal: document.querySelector("#deleteConfirmModal"),
  deleteConfirmMessage: document.querySelector("#deleteConfirmMessage"),
  cancelDeleteFileButton: document.querySelector("#cancelDeleteFile"),
  confirmDeleteFileButton: document.querySelector("#confirmDeleteFile"),
  environmentModal: document.querySelector("#environmentModal"),
  environmentRows: document.querySelector("#environmentRows"),
  environmentStatus: document.querySelector("#environmentStatus"),
  webcontainerButton: document.querySelector("#startWebContainerButton"),
  vitestButton: document.querySelector("#runVitestButton"),
  imageToHtmlButton: document.querySelector("#imageToHtmlButton"),
  imageToHtmlInput: document.querySelector("#imageToHtmlInput")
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
let pasteDetectionTimer;
let pasteDetectionRequest = 0;
let extensionManager;
let runtimeEnvironment = Object.create(null);
const installedExtensionContributions = new Map();
let extensionSnippetProviders = [];
let webcontainerInstance;
let webcontainerBootPromise;
let webcontainerWorkspaceMounted = false;
let webcontainerShell;
let webcontainerInputWriter;
let webcontainerInputListener;
let webcontainerFileSyncTimer;
const webcontainerPendingFileSyncs = new Map();
let webcontainerSyncChain = Promise.resolve();
let webcontainerFsWatcher;
let webcontainerImportTimer;
const webcontainerPendingImportEvents = new Map();
const collapsedArchives = new Set();
let activeArchiveRoot = "";
let selectedRunMode = "";
let previewStartupTimer;
let zipProjectStarting = false;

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

function createWebContainerFileTree() {
  const tree = Object.create(null);
  for (const file of state.files) {
    const path = normalizeProjectPath(file.name);
    if (!path) throw new Error(`WebContainer için güvenli olmayan dosya yolu: ${file.name}`);
    const parts = path.split("/");
    let directory = tree;
    for (let index = 0; index < parts.length - 1; index++) {
      const part = parts[index];
      if (directory[part]?.file) throw new Error(`Dosya ve klasör yolu çakışıyor: ${file.name}`);
      if (!directory[part]) directory[part] = { directory: Object.create(null) };
      directory = directory[part].directory;
    }
    const filename = parts.at(-1);
    if (directory[filename]?.directory) throw new Error(`Dosya ve klasör yolu çakışıyor: ${file.name}`);
    directory[filename] = {
      file: { contents: file.binary ? decodeBase64(file.content) : file.content }
    };
  }
  return tree;
}

async function getWebContainer() {
  if (!window.isSecureContext || !window.crossOriginIsolated) {
    throw new Error("WebContainer HTTPS ve COOP/COEP başlıkları gerektirir. Tarayıcı desteğini ve site başlıklarını kontrol et.");
  }
  if (webcontainerInstance) return webcontainerInstance;
  if (!webcontainerBootPromise) {
    webcontainerBootPromise = (async () => {
      const { WebContainer } = await import("@webcontainer/api");
      webcontainerInstance = await WebContainer.boot({
        coep: "require-corp",
        workdirName: "coderun",
        forwardPreviewErrors: true
      });
      webcontainerInstance.on("error", error => writeTerminal(`WebContainer hatası: ${error.message}`));
      webcontainerInstance.on("server-ready", (port, url) => {
        window.clearTimeout(previewStartupTimer);
        zipProjectStarting = false;
        el.previewFrame.removeAttribute("srcdoc");
        el.previewFrame.src = url;
        writeTerminal(`Node önizleme sunucusu hazır · port ${port}`);
      });
      return webcontainerInstance;
    })().catch(error => {
      webcontainerBootPromise = undefined;
      throw error;
    });
  }
  return webcontainerBootPromise;
}

async function writeFileToWebContainer(file) {
  if (!webcontainerInstance || !webcontainerWorkspaceMounted) return;
  const path = normalizeProjectPath(file.name);
  if (!path) throw new Error(`WebContainer için güvenli olmayan dosya yolu: ${file.name}`);
  const parts = path.split("/");
  if (parts.length > 1) {
    await webcontainerInstance.fs.mkdir(`/${parts.slice(0, -1).join("/")}`, { recursive: true });
  }
  await webcontainerInstance.fs.writeFile(
    `/${path}`,
    file.binary ? decodeBase64(file.content) : file.content
  );
}

function scheduleWebContainerFileSync(file) {
  if (!webcontainerInstance || !webcontainerWorkspaceMounted) return;
  webcontainerPendingFileSyncs.set(file.name, file);
  window.clearTimeout(webcontainerFileSyncTimer);
  webcontainerFileSyncTimer = window.setTimeout(flushWebContainerFileSync, 250);
}

function flushWebContainerFileSync() {
  window.clearTimeout(webcontainerFileSyncTimer);
  const files = [...webcontainerPendingFileSyncs.values()];
  webcontainerPendingFileSyncs.clear();
  webcontainerSyncChain = webcontainerSyncChain.then(async () => {
    for (const file of files) {
      try {
        await writeFileToWebContainer(file);
      } catch (error) {
        writeTerminal(`WebContainer dosya eşitleme hatası: ${error.message}`);
      }
    }
  });
  return webcontainerSyncChain;
}

async function removeFileFromWebContainer(name) {
  if (!webcontainerInstance || !webcontainerWorkspaceMounted) return;
  const path = normalizeProjectPath(name);
  if (!path) return;
  webcontainerPendingFileSyncs.delete(name);
  await flushWebContainerFileSync();
  webcontainerSyncChain = webcontainerSyncChain.then(async () => {
    try {
      await webcontainerInstance.fs.rm(`/${path}`, { force: true });
    } catch (error) {
      writeTerminal(`WebContainer dosya silme hatası: ${error.message}`);
    }
  });
  await webcontainerSyncChain;
}

async function removeArchiveFromWebContainer(root) {
  if (!webcontainerInstance || !webcontainerWorkspaceMounted) return;
  const path = normalizeProjectPath(root);
  if (!path) {
    writeTerminal(`WebContainer ZIP yolu geçersiz: ${root}`);
    return;
  }
  await flushWebContainerFileSync();
  webcontainerSyncChain = webcontainerSyncChain.then(async () => {
    try {
      await webcontainerInstance.fs.rm(`/${path}`, { recursive: true, force: true });
    } catch (error) {
      writeTerminal(`WebContainer ZIP silme hatası: ${error.message}`);
    }
  });
  await webcontainerSyncChain;
}

function shouldImportWebContainerPath(path) {
  const parts = path.split("/");
  return !parts.some(part =>
    ["node_modules", ".git", ".npm", ".yarn", ".pnpm-store", ".cache", ".vite", "dist", "coverage"].includes(part)
  ) && !/^\.env(?:\..*)?$/i.test(parts.at(-1));
}

function watchWebContainerWorkspace(instance) {
  if (webcontainerFsWatcher) return;
  webcontainerFsWatcher = instance.fs.watch("/", { recursive: true }, (event, filename) => {
    const rawPath = filename instanceof Uint8Array ? new TextDecoder().decode(filename) : filename;
    const path = normalizeProjectPath(rawPath || "");
    if (!path || !shouldImportWebContainerPath(path)) return;
    webcontainerPendingImportEvents.set(path, event);
    window.clearTimeout(webcontainerImportTimer);
    webcontainerImportTimer = window.setTimeout(syncWebContainerChangesToWorkspace, 350);
  });
}

async function syncWebContainerChangesToWorkspace() {
  const changes = [...webcontainerPendingImportEvents];
  webcontainerPendingImportEvents.clear();
  for (const [path, event] of changes) {
    try {
      const bytes = await webcontainerInstance.fs.readFile(`/${path}`);
      if (bytes.byteLength > 2 * 1024 * 1024) {
        writeTerminal(`WebContainer dosyası 2 MB sınırını aştığı için Dosyalar listesine alınmadı: ${path}`);
        continue;
      }
      const decoded = decodeFileBytes(bytes);
      const existing = getFile(path);
      if (existing?.content === decoded.content && existing.binary === decoded.binary) continue;
      if (existing) {
        Object.assign(existing, decoded);
      } else {
        const archive = state.files.find(file =>
          file.projectArchive && path.startsWith(`${file.projectArchive}/`)
        );
        state.files.push({
          name: path,
          language: extensionLanguage(path),
          ...(archive ? {
            projectArchive: archive.projectArchive,
            archiveLabel: archive.archiveLabel,
            archivePath: path.slice(archive.projectArchive.length + 1)
          } : {}),
          ...decoded
        });
      }
      if (state.activeFile === path && !decoded.binary) {
        el.editor.value = decoded.content;
        if (monacoEditor?.getValue() !== decoded.content) monacoEditor?.setValue(decoded.content);
      }
      renderFiles();
      save();
      writeTerminal(`Node terminalinden değişen dosya eşitlendi: ${path}`);
    } catch (error) {
      if (event === "rename" && error.code === "ENOENT") {
        if (getFile(path)) deleteFile(path);
      } else if (error.code !== "EISDIR" && error.code !== "ENOENT") {
        writeTerminal(`WebContainer dosyası eşitlenemedi (${path}): ${error.message}`);
      }
    }
  }
}

async function startWebContainerShell() {
  if (webcontainerShell) return;
  el.webcontainerButton.disabled = true;
  el.webcontainerButton.textContent = "Başlatılıyor…";
  showTerminal();
  clearTerminal();
  try {
    const instance = await getWebContainer();
    if (!webcontainerWorkspaceMounted) {
      await instance.mount(createWebContainerFileTree());
      webcontainerWorkspaceMounted = true;
    }
    watchWebContainerWorkspace(instance);
    const process = await instance.spawn("jsh", {
      terminal: { cols: terminal.cols, rows: terminal.rows },
      env: { ...runtimeEnvironment }
    });
    webcontainerShell = process;
    webcontainerInputWriter = process.input.getWriter();
    terminal.options.disableStdin = false;
    webcontainerInputListener = terminal.onData(data => {
      const sendInput = () => webcontainerInputWriter?.write(data).catch(error => {
        writeTerminal(`Node terminal girdi hatası: ${error.message}`);
      });
      if (/\r|\n/.test(data) && webcontainerPendingFileSyncs.size) {
        flushWebContainerFileSync().then(sendInput);
      } else {
        sendInput();
      }
    });
    el.webcontainerButton.textContent = "Node.js terminali açık";
    writeTerminal("Node.js WebContainer hazır. Örnek: npm install · node script.js");
    terminal.focus();

    process.output.pipeTo(new WritableStream({
      write(data) {
        terminal.write(data);
      }
    })).catch(error => {
      if (webcontainerShell === process) writeTerminal(`Node terminal çıktısı okunamadı: ${error.message}`);
    });
    process.exit.then(code => {
      if (webcontainerShell !== process) return;
      webcontainerShell = undefined;
      webcontainerInputListener?.dispose();
      webcontainerInputListener = undefined;
      const writer = webcontainerInputWriter;
      webcontainerInputWriter = undefined;
      writer?.close().catch(() => {});
      terminal.options.disableStdin = true;
      el.webcontainerButton.disabled = false;
      el.webcontainerButton.textContent = "Node.js terminalini başlat";
      writeTerminal(`Node terminali kapandı · çıkış kodu ${code}`);
    });
  } catch (error) {
    el.webcontainerButton.disabled = false;
    el.webcontainerButton.textContent = "Node.js terminalini başlat";
    writeTerminal(`WebContainer başlatılamadı: ${error.message}`);
  }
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
        scheduleWebContainerFileSync(active);
        save();
    },
    onMount: (editor, monacoApi) => {
        monacoEditor = editor;
        monaco = monacoApi;
      const themeName = editorTheme === "light"
        ? "vs"
        : editorTheme === "dracula" || editorTheme === "monokai"
          ? `coderun-${editorTheme}`
          : editorTheme;
      monaco.editor.setTheme(themeName);
      editor.updateOptions({
        wordWrap: editorWordWrap,
        autoClosingBrackets: editorAutoClosing ? "always" : "never",
        autoClosingQuotes: editorAutoClosing ? "always" : "never",
        autoIndent: editorAutoIndent ? "full" : "none"
      });
      extensionManager?.applySavedContributions();
    },
    onPaste: content => scheduleLanguageDetection(content, state.activeFile),
    onSelectionChange: (start, end) => {
        el.editor.setSelectionRange(start, end);
        el.editor.dispatchEvent(new Event("keyup"));
    }
  }));
}

function scheduleLanguageDetection(content, fileName) {
  window.clearTimeout(pasteDetectionTimer);
  const request = ++pasteDetectionRequest;
  pasteDetectionTimer = window.setTimeout(async () => {
    if (content.trim().length < 20) return;
    try {
      const results = await detectLanguage(content);
      if (request !== pasteDetectionRequest || state.activeFile !== fileName) return;
      const best = results[0];
      const nextLanguage = detectedLanguageNames[best?.languageId];
      if (!nextLanguage || best.confidence < 0.35) return;
      const file = getFile(fileName);
      if (!file || file.language === nextLanguage) return;
      file.language = nextLanguage;
      el.languageLabel.textContent = nextLanguage;
      renderEditor();
      renderFiles();
      save();
      writeTerminal(`Dil algılandı: ${nextLanguage} (${Math.round(best.confidence * 100)}% güven).`);
    } catch (error) {
      writeTerminal(`Dil algılama kullanılamıyor: ${error.message}`);
    }
  }, 350);
}

function applyExtensionContributions(contribution, activateTheme = false) {
  if (!contribution || typeof contribution.id !== "string" ||
    !Array.isArray(contribution.themes) || !Array.isArray(contribution.snippets)) {
    throw new Error("Uzantının güvenli tema/snippet verileri geçersiz.");
  }
  installedExtensionContributions.set(contribution.id, contribution);
  if (!monaco) return;

  extensionSnippetProviders.forEach(provider => provider.dispose());
  extensionSnippetProviders = [];
  let firstNewTheme;
  for (const [extensionId, extension] of installedExtensionContributions) {
    extension.themes.forEach((theme, index) => {
      if (!theme || typeof theme.label !== "string") return;
      const themeId = `vsix-${extensionId}-${index}`.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 100);
      const colors = Object.fromEntries(
        Object.entries(theme.colors || {})
          .filter(([key, value]) =>
            /^[a-zA-Z0-9._-]{1,120}$/.test(key) &&
            typeof value === "string" &&
            /^(#[0-9a-f]{3,8}|rgba?\([\d.,%\s]+\)|hsla?\([\d.,%\s]+\)|transparent)$/i.test(value)
          )
          .slice(0, 500)
      );
      const rules = (Array.isArray(theme.tokenColors) ? theme.tokenColors : []).slice(0, 2000).flatMap(token => {
        if (!token || typeof token !== "object" || !token.settings || typeof token.settings !== "object") return [];
        const scopes = Array.isArray(token.scope) ? token.scope : [token.scope];
        const tokenName = scopes.filter(scope => typeof scope === "string").slice(0, 30).join(" ");
        if (!tokenName) return [];
        const rule = { token: tokenName.slice(0, 500) };
        if (typeof token.settings.foreground === "string" &&
          /^#?[0-9a-f]{3,8}$/i.test(token.settings.foreground)) {
          rule.foreground = token.settings.foreground.replace(/^#/, "");
        }
        const styles = String(token.settings.fontStyle || "").split(/\s+/)
          .filter(style => ["italic", "bold", "underline", "strikethrough"].includes(style));
        if (styles.length) rule.fontStyle = styles.join(" ");
        return [rule];
      });
      monaco.editor.defineTheme(themeId, {
        base: /light/i.test(theme.uiTheme) ? "vs" : "vs-dark",
        inherit: true,
        rules,
        colors
      });
      if (activateTheme && !firstNewTheme) firstNewTheme = themeId;
    });
  }

  const languageIds = {
    javascript: "javascript", javascriptreact: "javascript", typescript: "typescript",
    typescriptreact: "typescript", python: "python", py: "python", c: "c", cpp: "cpp",
    "c++": "cpp", csharp: "csharp", java: "java", go: "go", rust: "rust", swift: "swift",
    kotlin: "kotlin", php: "php", ruby: "ruby", html: "html", css: "css", json: "json",
    yaml: "yaml", markdown: "markdown", sql: "sql", xml: "xml"
  };
  for (const extension of installedExtensionContributions.values()) {
    for (const contribution of extension.snippets) {
      if (!Array.isArray(contribution.languages) || !Array.isArray(contribution.items)) continue;
      for (const language of contribution.languages) {
        const languageId = languageIds[String(language).toLowerCase()];
        if (!languageId) continue;
        const items = contribution.items.slice(0, 500).filter(item =>
          typeof item.name === "string" && Array.isArray(item.prefixes) &&
          typeof item.body === "string"
        );
        if (!items.length) continue;
        extensionSnippetProviders.push(monaco.languages.registerCompletionItemProvider(languageId, {
          provideCompletionItems(model, position) {
            const word = model.getWordUntilPosition(position);
            const range = {
              startLineNumber: position.lineNumber,
              endLineNumber: position.lineNumber,
              startColumn: word.startColumn,
              endColumn: word.endColumn
            };
            const suggestions = items.flatMap(item => item.prefixes.map(prefix => ({
              label: prefix,
              detail: item.description || item.name,
              kind: monaco.languages.CompletionItemKind.Snippet,
              insertText: item.body,
              insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              range
            })));
            return { suggestions };
          }
        }));
      }
    }
  }

  if (firstNewTheme) {
    editorTheme = firstNewTheme;
    monaco.editor.setTheme(firstNewTheme);
  }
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
new ResizeObserver(() => {
  fitAddon.fit();
  webcontainerShell?.resize({ cols: terminal.cols, rows: terminal.rows });
}).observe(el.terminalOutput);
el.webcontainerButton.addEventListener("click", startWebContainerShell);
writeTerminal("coderun$ Çalıştırmaya hazır");

function extensionLanguage(name) {
  const ext = name.split(".").pop()?.toLowerCase();
  return {
    js: "JavaScript", ts: "TypeScript", py: "Python", java: "Java", c: "C", cpp: "C++",
    cs: "C#", go: "Go", rs: "Rust", swift: "Swift", kt: "Kotlin", php: "PHP", rb: "Ruby",
    html: "HTML", htm: "HTML", css: "CSS", xml: "XML", json: "JSON", yaml: "YAML", yml: "YAML",
    md: "Markdown", sql: "SQL", graphql: "GraphQL", gql: "GraphQL", asm: "Assembly",
    sh: "Bash", bash: "Bash", bf: "Brainfuck", clj: "Clojure", cob: "COBOL", coffee: "CoffeeScript",
    cr: "Crystal", dart: "Dart", ex: "Elixir", exs: "Elixir", erl: "Erlang", f: "Fortran",
    f90: "Fortran", fs: "F#", fsi: "F#", fsx: "F#", vb: "Visual Basic", d: "D", cjam: "CJam",
    groovy: "Groovy", hs: "Haskell", jl: "Julia", lua: "Lua", nim: "Nim", ml: "OCaml",
    m: "Octave", pas: "Pascal", pl: "Perl", ps1: "PowerShell", r: "R", scala: "Scala"
  }[ext] || "Text";
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, char => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;" })[char]);
}

function getFile(name) {
  return state.files.find(file => file.name === name);
}

function fileTypeIconClass(file) {
  const extension = file.name.split(".").pop()?.toLowerCase() || "";
  if (file.binary) return "codicon-file-binary";
  if (["png", "jpg", "jpeg", "gif", "webp", "svg", "mp3", "wav", "mp4", "webm"].includes(extension)) {
    return "codicon-file-media";
  }
  if (extension === "pdf") return "codicon-file-pdf";
  if (extension === "json") return "codicon-json";
  if (extension === "md" || extension === "markdown") return "codicon-markdown";
  if ([
    "js", "mjs", "cjs", "jsx", "ts", "tsx", "py", "java", "c", "h", "cpp", "hpp",
    "cs", "go", "rs", "swift", "kt", "php", "rb", "asm", "sh", "html", "htm",
    "css", "xml", "yaml", "yml", "sql", "graphql"
  ].includes(extension)) return "codicon-file-code";
  return "codicon-file";
}

function displayFileName(file) {
  return file.archivePath || file.name;
}

function renderFileRow(file, inArchive = false) {
  return `
    <div class="file-row ${inArchive ? "archive-file-row" : ""}">
      <button class="file-item ${file.name === state.activeFile ? "active" : ""}" data-file="${escapeHtml(file.name)}" title="${escapeHtml(displayFileName(file))}">
        <span class="file-icon codicon ${fileTypeIconClass(file)}" aria-hidden="true"></span>
        <span>${escapeHtml(displayFileName(file))}</span>
      </button>
      <button class="file-delete" data-delete-file="${escapeHtml(file.name)}" aria-label="${escapeHtml(displayFileName(file))} dosyasını sil" title="Dosyayı sil">×</button>
    </div>
  `;
}

function addFilesToWorkspace(files) {
  for (const file of files) {
    const existingIndex = state.files.findIndex(existing => existing.name === file.name);
    if (existingIndex === -1) {
      state.files.push(file);
    } else {
      state.files[existingIndex] = file;
    }
    scheduleWebContainerFileSync(file);
  }
}

function renderFiles() {
  const archives = new Map();
  const standaloneFiles = [];
  for (const file of state.files) {
    if (!file.projectArchive) {
      standaloneFiles.push(file);
      continue;
    }
    if (!archives.has(file.projectArchive)) {
      archives.set(file.projectArchive, { label: file.archiveLabel, files: [] });
    }
    archives.get(file.projectArchive).files.push(file);
  }
  const archiveRows = [...archives].map(([root, archive]) => {
    const collapsed = collapsedArchives.has(root);
    return `
      <div class="archive-group">
        <div class="archive-heading-row">
          <button class="archive-heading ${root === activeArchiveRoot ? "active" : ""}" data-archive="${escapeHtml(root)}" aria-expanded="${!collapsed}">
            <span class="archive-chevron">${collapsed ? "▸" : "▾"}</span>
            <span class="file-icon codicon codicon-file-zip archive-icon" aria-hidden="true"></span>
            <span class="archive-name" title="${escapeHtml(archive.label)}">${escapeHtml(archive.label)}</span>
            <small>${archive.files.length}</small>
          </button>
          <button class="archive-delete" data-delete-archive="${escapeHtml(root)}" aria-label="${escapeHtml(archive.label)} ZIP dosyasını sil" title="ZIP'i sil">×</button>
        </div>
        ${collapsed ? "" : `<div class="archive-children">${archive.files.map(file => renderFileRow(file, true)).join("")}</div>`}
      </div>
    `;
  }).join("");
  el.fileTree.innerHTML = standaloneFiles.map(file => renderFileRow(file)).join("") + archiveRows;
  el.fileTree.querySelectorAll(".file-item").forEach(button => {
    button.addEventListener("click", () => openFile(button.dataset.file));
  });
  el.fileTree.querySelectorAll(".file-delete").forEach(button => {
    button.addEventListener("click", () => requestDeleteFile(button.dataset.deleteFile, button));
  });
  el.fileTree.querySelectorAll(".archive-delete").forEach(button => {
    button.addEventListener("click", () => requestDeleteArchive(button.dataset.deleteArchive, button));
  });
  el.fileTree.querySelectorAll(".archive-heading").forEach(button => {
    button.addEventListener("click", () => {
      const root = button.dataset.archive;
      activeArchiveRoot = root;
      if (collapsedArchives.has(root)) collapsedArchives.delete(root);
      else collapsedArchives.add(root);
      renderFiles();
    });
  });
}

let pendingDeleteAction;
let deleteTrigger;

function requestDeleteFile(name, trigger) {
  if (!getFile(name)) return;
  openDeleteConfirmation(`${displayFileName(getFile(name))} dosyası silinecek.`, trigger, () => deleteFile(name));
}

function requestDeleteArchive(root, trigger) {
  const files = state.files.filter(file => file.projectArchive === root);
  if (!files.length) return;
  const label = files[0].archiveLabel || `${root}.zip`;
  openDeleteConfirmation(`${label} ve içindeki ${files.length} dosya silinecek.`, trigger, () => deleteArchive(root));
}

function requestDeleteAllFiles(trigger) {
  if (!state.files.length) return;
  openDeleteConfirmation(`${state.files.length} dosya ve ZIP projesi silinecek.`, trigger, deleteAllFiles);
}

function openDeleteConfirmation(message, trigger, action) {
  pendingDeleteAction = action;
  deleteTrigger = trigger;
  el.deleteConfirmMessage.textContent = message;
  el.deleteConfirmModal.classList.add("open");
  el.deleteConfirmModal.setAttribute("aria-hidden", "false");
  const rect = trigger.getBoundingClientRect();
  const dialog = el.deleteConfirmModal.querySelector(".delete-confirm-dialog");
  const width = dialog.offsetWidth;
  const rightSide = rect.right + width + 10 <= window.innerWidth;
  const left = rightSide ? rect.right + 8 : Math.max(8, rect.left - width - 8);
  dialog.style.left = `${left}px`;
  dialog.style.top = "8px";
  const top = Math.min(Math.max(8, rect.top - 4), Math.max(8, window.innerHeight - dialog.offsetHeight - 8));
  dialog.style.top = `${top}px`;
  el.cancelDeleteFileButton.focus();
}

function closeDeleteConfirmation() {
  el.deleteConfirmModal.classList.remove("open");
  el.deleteConfirmModal.setAttribute("aria-hidden", "true");
  pendingDeleteAction = undefined;
  if (deleteTrigger?.isConnected) deleteTrigger.focus();
  deleteTrigger = undefined;
}

function deleteFile(name) {
  const index = state.files.findIndex(file => file.name === name);
  if (index < 0) return;
  removeFileFromWebContainer(name);
  state.files.splice(index, 1);
  state.openTabs = state.openTabs.filter(tab => tab !== name);
  if (state.activeFile === name) {
    const nextFile = state.files.find(file => state.openTabs.includes(file.name)) || state.files[0];
    state.activeFile = "";
    if (nextFile) {
      openFile(nextFile.name);
      return;
    }
    el.editor.value = "";
    el.languageLabel.textContent = "Text";
    renderEditor();
  }
  renderFiles();
  renderTabs();
  save();
}

function deleteArchive(root) {
  const removedNames = new Set(
    state.files.filter(file => file.projectArchive === root).map(file => file.name)
  );
  if (!removedNames.size) return;
  removeArchiveFromWebContainer(root);
  state.files = state.files.filter(file => !removedNames.has(file.name));
  state.openTabs = state.openTabs.filter(name => !removedNames.has(name));
  collapsedArchives.delete(root);
  if (activeArchiveRoot === root) activeArchiveRoot = "";
  if (removedNames.has(state.activeFile)) {
    const nextFile = state.files.find(file => state.openTabs.includes(file.name)) || state.files[0];
    state.activeFile = "";
    if (nextFile) {
      openFile(nextFile.name);
      return;
    }
    el.editor.value = "";
    el.languageLabel.textContent = "Text";
    selectedRunMode = "";
    renderEditor();
  }
  renderFiles();
  renderTabs();
  save();
}

function deleteAllFiles() {
  const archiveRoots = new Set(state.files.map(file => file.projectArchive).filter(Boolean));
  for (const root of archiveRoots) removeArchiveFromWebContainer(root);
  for (const file of state.files) {
    if (!file.projectArchive) removeFileFromWebContainer(file.name);
  }
  state.files = [];
  state.openTabs = [];
  state.activeFile = "";
  activeArchiveRoot = "";
  selectedRunMode = "";
  collapsedArchives.clear();
  el.editor.value = "";
  el.languageLabel.textContent = "Text";
  renderEditor();
  renderFiles();
  renderTabs();
  save();
}

async function formatCurrentFile(event) {
  const file = getFile(state.activeFile);
  if (!file || file.binary) {
    showTerminal();
    writeTerminal("Biçimlendirilecek metin dosyası seçili değil.");
    return;
  }
  const button = event?.currentTarget;
  if (button) button.disabled = true;
  try {
    const formatted = await formatCode(file.content, file.language, file.name);
    file.content = formatted;
    el.editor.value = formatted;
    if (monacoEditor && monacoEditor.getValue() !== formatted) monacoEditor.setValue(formatted);
    el.editor.dispatchEvent(new Event("input"));
    scheduleWebContainerFileSync(file);
    save();
    showTerminal();
    writeTerminal(`${displayFileName(file)} Prettier ile biçimlendirildi.`);
  } catch (error) {
    showTerminal();
    writeTerminal(`Prettier biçimlendirme hatası: ${error.message}`);
  } finally {
    if (button?.isConnected) button.disabled = false;
  }
}

el.cancelDeleteFileButton.addEventListener("click", closeDeleteConfirmation);
el.deleteConfirmModal.addEventListener("click", event => {
  if (event.target === el.deleteConfirmModal) closeDeleteConfirmation();
});
el.confirmDeleteFileButton.addEventListener("click", () => {
  const action = pendingDeleteAction;
  closeDeleteConfirmation();
  action?.();
});
document.querySelector("#deleteAllFilesButton").addEventListener("click", event => {
  requestDeleteAllFiles(event.currentTarget);
});

function renderTabs() {
  el.tabbar.innerHTML = state.openTabs.map(name => `
    <button class="tab ${name === state.activeFile ? "active" : ""}" data-file="${escapeHtml(name)}">
      <span>${escapeHtml(displayFileName(getFile(name) || { name }))}</span>
      <span class="tab-close" data-close="${escapeHtml(name)}">×</span>
    </button>
  `).join("") + `
    <div class="editor-history-actions">
      <button type="button" data-editor-action="format" title="Kodu biçimlendir" aria-label="Kodu biçimlendir">
        <span class="codicon codicon-symbol-keyword" aria-hidden="true"></span>
      </button>
      <button type="button" data-editor-history="undo" title="Geri al" aria-label="Geri al">
        <svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-2"/></svg>
      </button>
      <button type="button" data-editor-history="redo" title="İleri al" aria-label="İleri al">
        <svg viewBox="0 0 24 24"><path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h2"/></svg>
      </button>
    </div>
  `;
  el.tabbar.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", event => {
      if (event.target.dataset.close) {
        closeTab(event.target.dataset.close);
      } else {
        openFile(tab.dataset.file);
      }
    });
  });
  el.tabbar.querySelector("[data-editor-action='format']")?.addEventListener("click", formatCurrentFile);
  el.tabbar.querySelectorAll("[data-editor-history]").forEach(button => {
    button.addEventListener("click", () => {
      monacoEditor?.trigger("toolbar", button.dataset.editorHistory, null);
      monacoEditor?.focus();
    });
  });
}

function openFile(name) {
  const file = getFile(name);
  if (!file) return;
  state.activeFile = name;
  activeArchiveRoot = file.projectArchive || "";
  selectedRunMode = file.projectArchive ? "zip" : "";
  if (!state.openTabs.includes(name)) state.openTabs.push(name);
  el.editor.value = file.content;
  el.editor.setSelectionRange(0, 0);
  el.languageLabel.textContent = selectedRunMode ? "ZIP Projesi" : file.language;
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
  const file = getFile(state.activeFile);
  selectedRunMode = option.dataset.language === "ZIP Projesi" ? "zip" : "";
  if (selectedRunMode) {
    el.languageLabel.textContent = "ZIP Projesi";
  } else if (file) {
    el.languageLabel.textContent = option.dataset.language;
    file.language = option.dataset.language;
    renderEditor();
    save();
  } else {
    el.languageLabel.textContent = option.dataset.language;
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

async function downloadProjectFiles() {
  if (!state.files.length) throw new Error("İndirilecek proje dosyası yok.");
  const zip = new JSZip();
  state.files.forEach(file => {
    zip.file(file.name, file.binary ? decodeBase64(file.content) : file.content);
  });
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "coderun.zip";
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

document.querySelector("#downloadProjectButton").addEventListener("click", async () => {
  try {
    await downloadProjectFiles();
  } catch (error) {
    showTerminal();
    writeTerminal(`Proje ZIP'i indirilemedi: ${error.message}`);
  }
});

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
const previewEscapeBridge = `<script>document.addEventListener("keydown",event=>{if(event.key==="Escape")setTimeout(()=>parent.postMessage({coderunPreviewEscape:true},"*"),0)},true)<\/script>`;

const assetMimeTypes = {
  avif: "image/avif", gif: "image/gif", ico: "image/x-icon", jpeg: "image/jpeg",
  jpg: "image/jpeg", mp3: "audio/mpeg", mp4: "video/mp4", otf: "font/otf",
  pdf: "application/pdf", png: "image/png", svg: "image/svg+xml", ttf: "font/ttf",
  txt: "text/plain", wav: "audio/wav", webm: "video/webm", webp: "image/webp",
  woff: "font/woff", woff2: "font/woff2"
};

function assetDataUrl(file) {
  if (!file) return undefined;
  const extension = file.name.split(".").pop()?.toLowerCase();
  const mime = assetMimeTypes[extension];
  if (!mime) return undefined;
  if (file.binary) return `data:${mime};base64,${file.content}`;
  if (extension === "svg") return `data:${mime},${encodeURIComponent(file.content)}`;
  return undefined;
}

function createEnvironmentRow(name = "", value = "") {
  const row = document.createElement("div");
  row.className = "env-row";
  const keyInput = document.createElement("input");
  keyInput.type = "text";
  keyInput.placeholder = "VARIABLE_NAME";
  keyInput.setAttribute("aria-label", "Variable name");
  keyInput.autocomplete = "off";
  keyInput.value = name;

  const valueInput = document.createElement("input");
  valueInput.type = "password";
  valueInput.placeholder = "Value";
  valueInput.setAttribute("aria-label", `${name || "Environment"} value`);
  valueInput.autocomplete = "new-password";
  valueInput.value = value;

  const revealButton = document.createElement("button");
  revealButton.type = "button";
  revealButton.className = "env-reveal";
  revealButton.textContent = "Göster";
  revealButton.addEventListener("click", () => {
    const reveal = valueInput.type === "password";
    valueInput.type = reveal ? "text" : "password";
    revealButton.textContent = reveal ? "Gizle" : "Göster";
  });

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "env-remove";
  removeButton.textContent = "×";
  removeButton.setAttribute("aria-label", "Değişkeni kaldır");
  removeButton.addEventListener("click", () => row.remove());

  row.append(keyInput, valueInput, revealButton, removeButton);
  return row;
}

function renderEnvironmentRows() {
  el.environmentRows.replaceChildren();
  const entries = Object.entries(runtimeEnvironment);
  if (entries.length) {
    entries.forEach(([name, value]) => el.environmentRows.append(createEnvironmentRow(name, value)));
  } else {
    el.environmentRows.append(createEnvironmentRow());
  }
}

function openEnvironmentModal() {
  renderEnvironmentRows();
  el.environmentStatus.textContent = "";
  el.environmentModal.classList.add("open");
  el.environmentModal.setAttribute("aria-hidden", "false");
  el.environmentRows.querySelector("input")?.focus();
}

function closeEnvironmentModal() {
  el.environmentModal.classList.remove("open");
  el.environmentModal.setAttribute("aria-hidden", "true");
  el.environmentRows.replaceChildren();
  el.environmentStatus.textContent = "";
}

function applyEnvironmentVariables() {
  const rows = [...el.environmentRows.querySelectorAll(".env-row")];
  if (rows.length > 50) {
    el.environmentStatus.textContent = "En fazla 50 değişken ekleyebilirsin.";
    return;
  }
  const next = Object.create(null);
  let totalLength = 0;
  for (const row of rows) {
    const name = row.querySelector('input[type="text"]').value.trim();
    const value = row.querySelector('input[type="password"], input[type="text"]:not([placeholder="VARIABLE_NAME"])')?.value ?? "";
    if (!name && !value) continue;
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(name) ||
      ["__proto__", "prototype", "constructor"].includes(name)) {
      el.environmentStatus.textContent = `Değişken adı geçersiz: ${name || "(boş)"}. Harf veya _ ile başla; harf, rakam ve _ kullan.`;
      return;
    }
    if (Object.hasOwn(next, name)) {
      el.environmentStatus.textContent = `Aynı isim birden fazla kullanılmış: ${name}.`;
      return;
    }
    if (value.length > 10_000) {
      el.environmentStatus.textContent = `${name} değeri 10.000 karakter sınırını aşıyor.`;
      return;
    }
    totalLength += name.length + value.length;
    if (totalLength > 64_000) {
      el.environmentStatus.textContent = "Toplam environment değişkeni boyutu 64.000 karakteri aşıyor.";
      return;
    }
    next[name] = value;
  }
  runtimeEnvironment = next;
  closeEnvironmentModal();
  showTerminal();
  writeTerminal(`${Object.keys(runtimeEnvironment).length} environment değişkeni bu sekme için uygulandı; diske veya paylaşım bağlantısına kaydedilmedi.`);
  if (webcontainerShell) writeTerminal("Açık Node shell'i eski env değerlerini kullanıyor; yeni değerler için shell'i `exit` ile kapatıp yeniden başlat.");
}

document.querySelector("#environmentButton").addEventListener("click", openEnvironmentModal);
document.querySelector("#closeEnvironmentButton").addEventListener("click", closeEnvironmentModal);
document.querySelector("#cancelEnvironmentButton").addEventListener("click", closeEnvironmentModal);
document.querySelector("#addEnvironmentVariableButton").addEventListener("click", () => {
  if (el.environmentRows.querySelectorAll(".env-row").length >= 50) {
    el.environmentStatus.textContent = "En fazla 50 değişken ekleyebilirsin.";
    return;
  }
  el.environmentRows.append(createEnvironmentRow());
  el.environmentRows.querySelector(".env-row:last-child input")?.focus();
  el.environmentStatus.textContent = "";
});
document.querySelector("#saveEnvironmentButton").addEventListener("click", applyEnvironmentVariables);
el.environmentModal.addEventListener("click", event => {
  if (event.target === el.environmentModal) closeEnvironmentModal();
});

function previewEnvironmentScript() {
  const serialized = JSON.stringify(runtimeEnvironment)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return `<script>globalThis.__CODERUN_ENV__=${serialized};globalThis.process={env:globalThis.__CODERUN_ENV__};<\/script>`;
}

function buildPreview() {
  const active = getFile(state.activeFile);
  const previewFiles = active?.projectArchive
    ? state.files.filter(file => file.projectArchive === active.projectArchive)
    : state.files.filter(file => !file.projectArchive);
  const htmlFile = active?.language === "HTML" ? active
    : previewFiles.find(file => /(^|\/)index\.html$/i.test(file.name));
  const safeJs = code => code.replace(/<\/script/gi, "<\\/script");
  const environmentScript = previewEnvironmentScript();
  const tensorflowPreviewScript = '<script src="https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js" crossorigin="anonymous"><\/script>';
  if (active?.language === "JavaScript" && !htmlFile) return `${environmentScript}${tensorflowPreviewScript}${consoleBridge}${previewEscapeBridge}<script>${safeJs(active.content)}<\/script>`;
  if (htmlFile) {
    const dir = htmlFile.name.includes("/") ? htmlFile.name.slice(0, htmlFile.name.lastIndexOf("/") + 1) : "";
    const find = ref => {
      const path = resolveProjectPath(dir, ref, htmlFile.projectArchive || "");
      return path ? getFile(path) : undefined;
    };
    const inlineCssAssets = (css, baseDir) => css.replace(/url\((["']?)(.*?)\1\)/gi, (match, quote, reference) => {
      const path = resolveProjectPath(baseDir, reference, htmlFile.projectArchive || "");
      const url = assetDataUrl(path ? getFile(path) : undefined);
      return url ? `url("${url}")` : match;
    });
    // Fonksiyonla değiştirme: içerikteki $& gibi diziler bozulmasın
    const html = htmlFile.content
      .replace(/<link\b[^>]*?href=["']([^"']+\.css)["'][^>]*>/gi, (tag, ref) => {
        const css = find(ref);
        if (!css || css.binary) return tag;
        const cssDir = css.name.includes("/") ? css.name.slice(0, css.name.lastIndexOf("/") + 1) : "";
        return `<style>${inlineCssAssets(css.content, cssDir)}</style>`;
      })
      .replace(/<script\b[^>]*?src=["']([^"']+\.js)["'][^>]*>\s*<\/script>/gi, (tag, ref) => {
        const script = find(ref);
        return script && !script.binary
          ? `<script${/type=["']module/i.test(tag) ? ' type="module"' : ""}>${safeJs(script.content)}<\/script>`
          : tag;
      })
      .replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (tag, attributes, css) =>
        `<style${attributes}>${inlineCssAssets(css, dir)}</style>`
      )
      .replace(/\b(src|poster|href)=["']([^"']+)["']/gi, (attribute, name, reference) => {
        const url = assetDataUrl(find(reference));
        return url ? `${name}="${url}"` : attribute;
      });
    if (/<head[^>]*>/i.test(html)) {
      return html.replace(/<head[^>]*>/i, match => match + environmentScript + tensorflowPreviewScript + consoleBridge + previewEscapeBridge);
    }
    return environmentScript + tensorflowPreviewScript + consoleBridge + previewEscapeBridge + html;
  }
  if (active?.language === "CSS") return `${previewEscapeBridge}<style>${active.content}</style><main style="padding:32px;font-family:sans-serif"><h2>CSS Önizleme</h2></main>`;
  if (active?.language === "Markdown") {
    const markdown = DOMPurify.sanitize(markdownRenderer.render(active.content), {
      USE_PROFILES: { html: true }
    });
    return `${previewEscapeBridge}<style>
      :root{color-scheme:dark}body{margin:0;background:#0d0f12;color:#d7dbe2;font:15px/1.7 Inter,system-ui,sans-serif}.markdown-body{max-width:900px;margin:0 auto;padding:32px 28px 56px}h1,h2,h3{color:#f4f5f7;line-height:1.25}a{color:#a7ef45}code,pre{font-family:ui-monospace,SFMono-Regular,Consolas,monospace}code{padding:2px 5px;border-radius:4px;background:#1a1d23}pre{overflow:auto;padding:16px;border:1px solid #25282f;border-radius:8px;background:#090a0c}pre code{padding:0;background:transparent}blockquote{margin:16px 0;padding-left:16px;border-left:3px solid #a7ef45;color:#aeb3bd}table{border-collapse:collapse}th,td{padding:7px 10px;border:1px solid #343943}img{max-width:100%}
    </style><article class="markdown-body">${markdown}</article>`;
  }
  return `${previewEscapeBridge}<pre style="padding:24px;font-family:monospace;white-space:pre-wrap">${escapeHtml(active?.content || "Önizleme bulunamadı.")}</pre>`;
}

function showPreviewStatus(message, detail = "BY: CodeRun") {
  window.clearTimeout(previewStartupTimer);
  setPreviewDocument(`<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
    *{box-sizing:border-box}html,body{width:100%;height:100%;margin:0}body{display:grid;place-items:center;background:#090a0c;color:#eef0f3;font:14px Inter,system-ui,sans-serif}.status{text-align:center;padding:24px}.spinner{width:32px;height:32px;margin:0 auto 22px;border:3px solid #30343b;border-top-color:#a7ef45;border-radius:50%;animation:spin .8s linear infinite}h1{margin:0 0 12px;font-size:clamp(16px,3vw,22px);font-weight:650}p{margin:0;color:#a7ef45;font-size:12px;letter-spacing:.5px}@keyframes spin{to{transform:rotate(360deg)}}
  </style><main class="status"><div class="spinner" aria-hidden="true"></div><h1>${escapeHtml(message)}</h1><p>${escapeHtml(detail)}</p></main></html>`);
}

function setPreviewDocument(content) {
  el.previewFrame.removeAttribute("src");
  el.previewFrame.srcdoc = content;
}

function loadPotraceWasm() {
  if (!potraceModulePromise) {
    potraceModulePromise = import("esm-potrace-wasm")
      .then(async module => {
        await module.init();
        return module;
      })
      .catch(error => {
        potraceModulePromise = undefined;
        throw error;
      });
  }
  return potraceModulePromise;
}

async function generateHtmlFromImage(image) {
  showTerminal();
  clearTerminal();
  el.imageToHtmlButton.disabled = true;
  el.imageToHtmlButton.setAttribute("aria-busy", "true");
  let worker;
  let bitmap;
  try {
    if (!image.type.startsWith("image/")) {
      throw new Error("Lütfen bir görsel dosyası seç.");
    }
    if (image.size > 20 * 1024 * 1024) {
      throw new Error("Görsel dosyası 20 MB sınırını aşıyor.");
    }
    writeTerminal(`OCR başlatılıyor: ${image.name}`);

    bitmap = await createImageBitmap(image);
    const { width, height } = bitmap;
    const iconMode = isIconImage(width, height);
    const scale = iconMode ? Math.min(1, 720 / Math.max(width, height)) : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Görsel analizi için Canvas 2D kullanılamıyor.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const imagePixels = context.getImageData(0, 0, canvas.width, canvas.height);

    const minimumConfidence = 82;
    let recognizedLines = [];
    let recognizedWords = [];
    try {
      writeTerminal("Yerel PaddleOCR motoru hazırlanıyor; ilk kullanımda model dosyaları indirilir.");
      const { INLINED_ORT_VERSION, PaddleOCR } = await import("@uzen/paddleocr-js");
      if (!INLINED_ORT_VERSION) {
        throw new Error("PaddleOCR does not expose its ONNX Runtime version.");
      }
      const ocr = await PaddleOCR.create({
        lang: "tr",
        ocrVersion: "PP-OCRv6",
        worker: true,
        ortOptions: {
          backend: "wasm",
          numThreads: 1,
          wasmPaths: `https://cdn.jsdelivr.net/npm/onnxruntime-web@${INLINED_ORT_VERSION}/dist/`
        }
      });
      try {
        const result = await ocr.predict(image);
        recognizedLines = filterReliableOcrLines(
          normalizePaddleOcrItems(result.items),
          minimumConfidence
        );
      } finally {
        await ocr.dispose();
      }
      if (recognizedLines.length) {
        writeTerminal(`PaddleOCR ${recognizedLines.length} güvenilir metin satırı buldu.`);
      }
    } catch (error) {
      writeTerminal(`PaddleOCR kullanılamadı: ${error.message}; Tesseract ile devam ediliyor.`);
    }

    if (!recognizedLines.length) {
      const { createWorker } = await import("tesseract.js");
      let lastStatus = "";
      worker = await createWorker("tur+eng", 1, {
        logger: ({ status }) => {
          if (status && status !== lastStatus) {
            lastStatus = status;
            writeTerminal(`OCR: ${status}`);
          }
        }
      });
      const { data } = await worker.recognize(image, {}, { blocks: true });
      recognizedLines = (data.blocks || []).flatMap(block =>
        (block.paragraphs || []).flatMap(paragraph => paragraph.lines || [])
      );
      recognizedWords = data.words?.length
        ? data.words
        : recognizedLines.flatMap(line => line.words || []);
    }

    const lines = recognizedWords.length
      ? clusterOcrWords(recognizedWords, minimumConfidence, imagePixels)
      : filterReliableOcrLines(recognizedLines, minimumConfidence);
    const maskBoxes = recognizedWords.length
      ? filterReliableOcrWords(recognizedWords, minimumConfidence)
      : lines;
    if (!lines.length) writeTerminal("Güvenilir metin bulunamadı; yalnızca görsel katmanları oluşturuluyor.");

    const imageAnalysis = analyzeImagePixels(
      imagePixels,
      width,
      height,
      [...maskBoxes, ...lines],
      { vectorArtwork: true }
    );
    imageAnalysis.useVectorArtwork = true;
    let vectorOmitted = false;
    if (iconMode) {
      writeTerminal("İkon modu: grafik katmanı vektörleştiriliyor...");
      const { potrace } = await loadPotraceWasm();
      const vectorInput = maskOcrTextForVector(imagePixels, maskBoxes, imageAnalysis.textStyles, width, height);
      const potraceCanvas = preparePotraceCanvas(vectorInput);
      const vectorSvg = await traceImageSvg(potrace, potraceCanvas);
      vectorOmitted = vectorSvg.length > 1_500_000;
      if (vectorOmitted) {
        imageAnalysis.artworkFallback = canvas.toDataURL("image/png");
      } else {
        imageAnalysis.vectorSvg = vectorSvg;
      }
    } else {
      writeTerminal("Ekran görüntüsü modu: renkli arka plan ve metin katmanları korunuyor...");
      const imageWithoutText = maskOcrTextForVector(imagePixels, maskBoxes, imageAnalysis.textStyles, width, height);
      const output = context.createImageData(canvas.width, canvas.height);
      output.data.set(imageWithoutText.data);
      context.putImageData(output, 0, 0);
      imageAnalysis.photoBase = canvas.toDataURL("image/png");
    }
    const file = {
      name: "index.html",
      language: "HTML",
      content: buildImageHtml(lines, width, height, imageAnalysis)
    };
    addFilesToWorkspace([file]);
    openFile(file.name);
    setPreviewDocument(buildPreview());
    writeTerminal(`Görselden ${lines.length} güvenilir metin bloğu çıkarıldı; index.html önizlemede açıldı.`);
    if (vectorOmitted) writeTerminal("SVG boyut sınırını aştı; kareli katmanlar yerine görselin tek parça PNG yedeği kullanıldı.");
  } catch (error) {
    writeTerminal(`Görselden HTML üretilemedi: ${error.message}`);
  } finally {
    bitmap?.close();
    if (worker) {
      try {
        await worker.terminate();
      } catch (error) {
        writeTerminal(`OCR worker kapatılamadı: ${error.message}`);
      }
    }
    el.imageToHtmlButton.disabled = false;
    el.imageToHtmlButton.removeAttribute("aria-busy");
  }
}

function showPreviewLoading() {
  showPreviewStatus("Kodlar çalıştırılıyor, lütfen bekleyiniz...");
  previewStartupTimer = window.setTimeout(() => {
    zipProjectStarting = false;
    showPreviewStatus("Uygulama henüz başlamadı", "Terminal çıktısını kontrol edin · BY: CodeRun");
  }, 90_000);
}

window.addEventListener("message", event => {
  if (event.source !== el.previewFrame.contentWindow || !event.data?.coderun) return;
  writeTerminal(`${event.data.coderun}: ${String(event.data.text)}`);
});

function showTerminal() {
  el.terminal.style.display = "";
  document.querySelector(".editor-pane").style.gridTemplateRows = "";
}

function riskWarningsForCode(content) {
  const warnings = [];
  if (/\bwhile\s*\(\s*(?:true|1)\s*\)|\bwhile\s+True\s*:|for\s*\(\s*;\s*;\s*\)/i.test(content)) {
    warnings.push("Sonsuz döngü olabilecek bir ifade bulundu; çalıştırma zaman aşımına uğrayabilir.");
  }
  const largeSize = "(?:\\d{8,}|\\d+(?:\\.\\d+)?\\s*[eE]\\s*[7-9]\\d*)";
  if (new RegExp(`\\bnew\\s+(?:Array|(?:Uint|Int|Float|BigInt)\\w*Array)\\s*\\(\\s*${largeSize}`, "i").test(content)
    || new RegExp(`\\bArray\\.from\\s*\\(\\s*\\{\\s*length\\s*:\\s*${largeSize}`, "i").test(content)
    || new RegExp(`\\bnew\\s+[A-Za-z_$][\\w.$]*\\s*\\[\\s*${largeSize}\\s*\\]`, "i").test(content)
    || new RegExp(`\\bmalloc\\s*\\(\\s*${largeSize}`, "i").test(content)
    || new RegExp(`\\bcalloc\\s*\\(\\s*\\d+\\s*,\\s*${largeSize}`, "i").test(content)) {
    warnings.push("Çok büyük bir dizi/tampon ayırma girişimi bulundu; bellek tüketimi yüksek olabilir.");
  }
  return warnings;
}

function writeRiskWarnings(content) {
  for (const warning of riskWarningsForCode(content)) {
    writeTerminal(`\x1b[33mUyarı: ${warning}\x1b[0m`);
  }
}

async function runWithPiston(file, language, projectFiles = [file]) {
  const runtime = PISTON_RUNTIMES[language];
  if (!runtime) {
    throw new Error(`${language} için Piston çalıştırma desteği yapılandırılmamış.`);
  }
  if (Object.keys(runtimeEnvironment).length) {
    clearTerminal();
    writeTerminal("Bu Piston API'si environment variables desteklemiyor. Değerler gönderilmedi ve kod çalıştırılmadı. Değişkenleri kullanmak için environment desteği olan güvenilir bir executor gerekir.");
    return;
  }
  const runButton = document.querySelector("#runButton");
  runButton.disabled = true;
  runButton.setAttribute("aria-busy", "true");
  clearTerminal();
  writeRiskWarnings(file.content);
  writeTerminal(`coderun$ ${language} çalıştırılıyor...`);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 30_000);
  try {
    writeTerminal("Kaynak kod Piston API'ye gönderiliyor.");
    const additionalFiles = projectFiles
      .filter(projectFile => projectFile.name !== file.name && !projectFile.binary)
      .map(projectFile => ({
        name: projectFile.archivePath || displayFileName(projectFile),
        content: projectFile.content
      }));
    const response = await fetch(PISTON_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        language: runtime.language,
        version: runtime.version,
        files: [{ name: runtime.filename, content: file.content }, ...additionalFiles],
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

async function runCode(fileOnly = false) {
  showTerminal();
  if (!fileOnly && selectedRunMode === "zip") {
    await runZipProject();
    return;
  }
  const file = getFile(state.activeFile);
  const language = file?.language || el.languageLabel.textContent;
  if (!file) {
    writeTerminal("Çalıştırılacak dosya seçili değil.");
    return;
  }
  if (PISTON_RUNTIMES[language]) {
    await runWithPiston(file, language);
  } else {
    window.clearTimeout(previewStartupTimer);
    clearTerminal();
    writeRiskWarnings(file.content);
    setPreviewDocument(buildPreview());
    writeTerminal(`coderun$ ${language} önizlemesi yenilendi.`);
  }
}

function shellQuote(value) {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

async function runZipProject() {
  const activeFile = getFile(state.activeFile);
  const archiveRoot = activeArchiveRoot || activeFile?.projectArchive;
  const projectFiles = state.files.filter(file => file.projectArchive === archiveRoot);
  if (!archiveRoot || !projectFiles.length) {
    writeTerminal("ZIP projesi çalıştırmak için sol taraftan bir ZIP projesi aç.");
    return;
  }

  const packageFile = projectFiles.find(file => file.archivePath.split("/").at(-1).toLowerCase() === "package.json");
  if (packageFile) {
    let packageData;
    try {
      packageData = JSON.parse(packageFile.content);
    } catch (error) {
      writeTerminal(`package.json okunamadı: ${error.message}`);
      return;
    }
    if (!packageData || typeof packageData !== "object" || Array.isArray(packageData)) {
      writeTerminal("package.json bir JSON nesnesi olmalı.");
      return;
    }
    const packageRoot = packageFile.name.slice(0, packageFile.name.lastIndexOf("/"));
    const scripts = packageData.scripts && typeof packageData.scripts === "object" ? packageData.scripts : {};
    const usesVite = [packageData.dependencies, packageData.devDependencies]
      .some(dependencies => dependencies && typeof dependencies.vite === "string");
    const fallbackFile = typeof packageData.main === "string" && packageData.main
      ? packageData.main
      : projectFiles.some(file => file.name === `${packageRoot}/index.js`) ? "index.js" : "";
    const command = usesVite && scripts.dev ? "npm run dev -- --host 0.0.0.0"
      : scripts.start ? "npm run start"
        : scripts.dev ? "npm run dev"
        : fallbackFile ? `node ${shellQuote(fallbackFile)}`
          : "";
    if (!command) {
      writeTerminal("package.json içinde start/dev komutu veya çalıştırılabilir main dosyası bulunamadı.");
      return;
    }
    if (zipProjectStarting) return;
    zipProjectStarting = true;
    showTerminal();
    showPreviewLoading();
    await startWebContainerShell();
    if (!webcontainerInputWriter) {
      zipProjectStarting = false;
      window.clearTimeout(previewStartupTimer);
      showPreviewStatus("Node.js terminali başlatılamadı", "Terminal çıktısını kontrol edin · BY: CodeRun");
      writeTerminal("Node.js terminali başlatılamadığı için ZIP projesi çalıştırılamadı.");
      return;
    }
    try {
      await flushWebContainerFileSync();
      writeTerminal(`ZIP projesi başlatılıyor: ${packageFile.archiveLabel}`);
      await webcontainerInputWriter.write(`cd ${shellQuote(packageRoot)} && npm install && ${command}\r`);
    } catch (error) {
      zipProjectStarting = false;
      window.clearTimeout(previewStartupTimer);
      showPreviewStatus("ZIP projesi başlatılamadı", "Terminal çıktısını kontrol edin · BY: CodeRun");
      writeTerminal(`ZIP projesi başlatılamadı: ${error.message}`);
    }
    return;
  }

  const htmlEntry = projectFiles.find(file =>
    file.archivePath.split("/").at(-1).toLowerCase() === "index.html" && !file.binary
  ) || projectFiles.find(file => file.language === "HTML" && !file.binary);
  const codeEntry = projectFiles.find(file =>
    /^main\./i.test(file.archivePath.split("/").at(-1)) && PISTON_RUNTIMES[file.language] && !file.binary
  ) || projectFiles.find(file => PISTON_RUNTIMES[file.language] && !file.binary)
    || projectFiles.find(file => file.language === "JavaScript" && !file.binary);
  const entry = htmlEntry || codeEntry;
  if (!entry) {
    writeTerminal("ZIP içinde çalıştırılabilir HTML, JavaScript veya desteklenen kaynak dosyası bulunamadı.");
    return;
  }
  openFile(entry.name);
  if (PISTON_RUNTIMES[entry.language]) {
    showPreviewStatus("Kodlar çalıştırılıyor, lütfen bekleyiniz...", "Sonuç terminalde gösterilecek · BY: CodeRun");
    await runWithPiston(entry, entry.language, projectFiles);
    showPreviewStatus("Çalıştırma isteği tamamlandı", "Program çıktısını terminalde görebilirsiniz · BY: CodeRun");
  } else {
    await runCode(true);
  }
}

async function runVitestTests() {
  const activeFile = getFile(state.activeFile);
  const archiveRoot = activeArchiveRoot || activeFile?.projectArchive;
  const projectFiles = archiveRoot
    ? state.files.filter(file => file.projectArchive === archiveRoot)
    : state.files.filter(file => !file.projectArchive);
  const packageFile = projectFiles.find(file => file.name.split("/").at(-1) === "package.json");
  if (!packageFile) {
    showTerminal();
    writeTerminal("Vitest için ZIP projesinde veya çalışma alanında package.json bulunamadı.");
    return;
  }
  let packageData;
  try {
    packageData = JSON.parse(packageFile.content);
  } catch (error) {
    showTerminal();
    writeTerminal(`package.json okunamadı: ${error.message}`);
    return;
  }
  if (!packageData || typeof packageData !== "object" || Array.isArray(packageData)) {
    showTerminal();
    writeTerminal("package.json bir JSON nesnesi olmalı.");
    return;
  }
  const packageRoot = packageFile.name.slice(0, packageFile.name.lastIndexOf("/"));
  const filePrefix = packageRoot ? `${packageRoot}/` : "";
  const hasTests = projectFiles.some(file =>
    file.name.startsWith(filePrefix) &&
    /(?:^|\/)[^/]+\.(?:test|spec)\.(?:[cm]?js|[cm]?ts|jsx|tsx)$/i.test(file.name) &&
    !file.binary
  );
  if (!hasTests) {
    showTerminal();
    writeTerminal("Vitest test dosyası bulunamadı. *.test.* veya *.spec.* dosyası ekle.");
    return;
  }
  const dependencies = [
    packageData.dependencies,
    packageData.devDependencies
  ].filter(dependencies => dependencies && typeof dependencies === "object");
  const hasVitestDependency = dependencies.some(dependencies => typeof dependencies.vitest === "string");
  const installVitest = hasVitestDependency ? "" : `npm install --no-save vitest@${VITEST_VERSION} && `;
  const command = `cd ${shellQuote(packageRoot || ".")} && npm install && ${installVitest}npx vitest run`;

  el.vitestButton.disabled = true;
  showTerminal();
  await startWebContainerShell();
  if (!webcontainerInputWriter) {
    writeTerminal("Vitest başlatılamadı: önce Node.js WebContainer terminalini kullanılabilir hale getir.");
    el.vitestButton.disabled = false;
    return;
  }
  try {
    await flushWebContainerFileSync();
    clearTerminal();
    writeTerminal("Vitest testleri çalıştırılıyor...");
    await webcontainerInputWriter.write(`${command}\r`);
  } catch (error) {
    writeTerminal(`Vitest komutu gönderilemedi: ${error.message}`);
    el.vitestButton.disabled = false;
    return;
  }
  el.vitestButton.disabled = false;
}

document.querySelector("#runButton").addEventListener("click", runCode);
el.vitestButton.addEventListener("click", runVitestTests);
document.querySelector("#refreshPreview").addEventListener("click", async () => {
  const activeFile = getFile(state.activeFile);
  if (activeFile?.projectArchive || (selectedRunMode === "zip" && activeArchiveRoot)) {
    if (zipProjectStarting) return;
    if (el.previewFrame.hasAttribute("src") && !el.previewFrame.hasAttribute("srcdoc")) {
      el.previewFrame.src = el.previewFrame.src;
      return;
    }
    await runZipProject();
    return;
  }
  window.clearTimeout(previewStartupTimer);
  setPreviewDocument(buildPreview());
});
let previewEscapeFromFrame = false;

function setPreviewFullscreen(enabled) {
  el.previewPane.classList.toggle("fullscreen", enabled);
  const button = document.querySelector("#fullscreenPreview");
  button.title = enabled ? "Tam ekrandan çık (Esc)" : "Tam ekran";
  button.setAttribute("aria-label", button.title);
  previewEscapeFromFrame = false;
}

function handlePreviewEscape(fromFrame = false) {
  if (!el.previewPane.classList.contains("fullscreen")) return false;
  if (fromFrame && !previewEscapeFromFrame) {
    previewEscapeFromFrame = true;
    return true;
  }
  setPreviewFullscreen(false);
  return true;
}

document.querySelector("#fullscreenPreview").addEventListener("click", () => {
  setPreviewFullscreen(!el.previewPane.classList.contains("fullscreen"));
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    if (handlePreviewEscape(el.previewFrame === document.activeElement)) return;
    closePhotoHtmlModal();
    closeProjectModal();
    closeDeleteConfirmation();
    closeEnvironmentModal();
  }
});

window.addEventListener("message", event => {
  if (event.source !== el.previewFrame.contentWindow || !event.data?.coderunPreviewEscape) return;
  handlePreviewEscape(true);
});

const photoHtmlModal = document.querySelector("#photoHtmlModal");
const photoHtmlFrame = document.querySelector("#photoHtmlFrame");
function closePhotoHtmlModal() {
  photoHtmlModal.classList.remove("open");
  photoHtmlModal.setAttribute("aria-hidden", "true");
}

document.querySelector("#imageToHtmlButton").addEventListener("click", () => {
  photoHtmlModal.classList.add("open");
  photoHtmlModal.setAttribute("aria-hidden", "false");
});
document.querySelector("#closePhotoHtmlModal").addEventListener("click", closePhotoHtmlModal);
photoHtmlModal.addEventListener("click", event => {
  if (event.target === photoHtmlModal) closePhotoHtmlModal();
});
document.querySelector("#photoHtmlOcrButton").addEventListener("click", () => {
  closePhotoHtmlModal();
  el.imageToHtmlInput.click();
});
window.addEventListener("message", event => {
  if (
    event.source !== photoHtmlFrame.contentWindow ||
    event.data?.type !== "coderun:photo-html" ||
    typeof event.data.html !== "string"
  ) return;

  const file = { name: "index.html", language: "HTML", content: event.data.html };
  addFilesToWorkspace([file]);
  openFile(file.name);
  setPreviewDocument(buildPreview());
  closePhotoHtmlModal();
  writeTerminal("Fotoğraftan oluşturulan HTML index.html dosyasına aktarıldı.");
});

document.querySelector("#terminalClose").addEventListener("click", () => {
  el.terminal.style.display = "none";
  document.querySelector(".editor-pane").style.gridTemplateRows = "44px minmax(200px, 1fr) 0";
});

document.querySelector("#openFilesButton").addEventListener("click", () => document.querySelector("#fileInput").click());
document.querySelector("#openZipButton").addEventListener("click", () => document.querySelector("#zipInput").click());
el.imageToHtmlInput.addEventListener("change", async event => {
  const image = event.target.files?.[0];
  if (image) await generateHtmlFromImage(image);
  event.target.value = "";
});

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

function normalizeProjectPath(path) {
  const parts = path.replace(/\\/g, "/").split("/");
  if (parts.some(part => part === "..")) return "";
  return parts.filter(part => part && part !== ".").join("/");
}

function encodeBase64(bytes) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function decodeBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function decodeFileBytes(bytes) {
  try {
    const content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (content.includes("\0")) throw new Error("Binary file");
    return { content, binary: false };
  } catch {
    return { content: encodeBase64(bytes), binary: true };
  }
}

async function readBrowserFile(file, name = file.name) {
  const decoded = decodeFileBytes(new Uint8Array(await file.arrayBuffer()));
  return { name, language: extensionLanguage(name), ...decoded };
}

async function readZipEntries(file) {
  const zip = await JSZip.loadAsync(file);
  const imported = [];
  for (const [path, entry] of Object.entries(zip.files)) {
    if (entry.dir || /(^|\/)(__MACOSX|\.git)(\/|$)/.test(path)) continue;
    const name = normalizeProjectPath(entry.unsafeOriginalName || path);
    if (!name) continue;
    imported.push({
      name,
      language: extensionLanguage(name),
      ...decodeFileBytes(await entry.async("uint8array"))
    });
  }
  for (const entry of imported) {
    if (entry.language !== "Text" || entry.binary || entry.content.trim().length < 20) continue;
    try {
      const results = await detectLanguage(entry.content.slice(0, 100_000));
      const best = results[0];
      const detected = detectedLanguageNames[best?.languageId];
      if (detected && best.confidence >= 0.35) entry.language = detected;
    } catch (error) {
      writeTerminal(`ZIP içindeki dosyanın dili algılanamadı (${entry.name}): ${error.message}`);
      break;
    }
  }
  return imported;
}

function namespaceArchiveEntries(entries, filename, existingFiles = state.files) {
  const rawName = (filename || "project.zip").split(/[\\/]/).pop().replace(/\.zip$/i, "").trim();
  const base = normalizeProjectPath(rawName) || "project";
  const usedRoots = new Set(existingFiles.map(file => file.projectArchive).filter(Boolean));
  let root = base;
  for (let suffix = 2; usedRoots.has(root); suffix++) root = `${base} (${suffix})`;
  const label = `${root}.zip`;
  return entries.map(file => ({
    ...file,
    name: normalizeProjectPath(`${root}/${file.name}`),
    projectArchive: root,
    archiveLabel: label,
    archivePath: file.name
  }));
}

async function importZip(file, filename = file.name) {
  const imported = await readZipEntries(file);
  if (!imported.length) return [];
  const archivedFiles = namespaceArchiveEntries(imported, filename, state.files);
  addFilesToWorkspace(archivedFiles);
  const entry = archivedFiles.find(item =>
    item.archivePath.split("/").at(-1).toLowerCase() === "package.json"
  ) || archivedFiles.find(item =>
    item.archivePath.split("/").at(-1).toLowerCase() === "index.html" && !item.binary
  ) || archivedFiles.find(item =>
    /^main\./i.test(item.archivePath.split("/").at(-1)) && !item.binary
  ) || archivedFiles.find(item => !item.binary) || archivedFiles[0];
  openFile(entry.name);
  return archivedFiles;
}

const projectQueue = new Map();
let queuedZipCount = 0;
let projectQueueBusy = false;
let projectFileProcessing = Promise.resolve();

function renderProjectQueue() {
  const files = [...projectQueue.values()];
  el.projectQueueSummary.textContent = files.length
    ? `${files.length} dosya · ${queuedZipCount} ZIP`
    : "Henüz dosya eklenmedi";
  el.projectRunButton.disabled = files.length === 0 || projectQueueBusy;
  el.clearProjectQueueButton.disabled = files.length === 0 || projectQueueBusy;
  for (const id of ["addProjectFilesButton", "addProjectFolderButton", "addProjectZipsButton"]) {
    document.querySelector(`#${id}`).disabled = projectQueueBusy;
  }
  el.projectQueue.innerHTML = files.length
    ? files.map(file => `
      <div class="project-queue-item">
        <span>${file.binary ? "BIN" : escapeHtml(file.language.slice(0, 3).toUpperCase())}</span>
        <span title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</span>
        <small>${file.binary ? "binary" : "source"}</small>
        <button class="project-queue-remove" data-remove="${escapeHtml(file.name)}" aria-label="${escapeHtml(file.name)} dosyasını kaldır">×</button>
      </div>
    `).join("")
    : '<div class="project-queue-empty">Eklenen dosyalar ve ZIP içerikleri burada listelenir.</div>';
}

function openProjectModal() {
  el.projectModal.classList.add("open");
  el.projectModal.setAttribute("aria-hidden", "false");
}

function closeProjectModal() {
  el.projectModal.classList.remove("open");
  el.projectModal.setAttribute("aria-hidden", "true");
}

async function processProjectFiles(files) {
  projectQueueBusy = true;
  renderProjectQueue();
  try {
    for (const file of files) {
      try {
        if (file.name.toLowerCase().endsWith(".zip")) {
          const entries = namespaceArchiveEntries(
            await readZipEntries(file),
            file.name,
            [...state.files, ...projectQueue.values()]
          );
          for (const entry of entries) projectQueue.set(entry.name, entry);
          queuedZipCount++;
        } else {
          const name = normalizeProjectPath(file.webkitRelativePath || file.name);
          if (!name) {
            writeTerminal(`Güvenli olmayan dosya yolu atlandı: ${file.name}`);
            continue;
          }
          projectQueue.set(name, await readBrowserFile(file, name));
        }
      } catch (error) {
        writeTerminal(`${file.name} eklenemedi: ${error.message}`);
      }
    }
  } finally {
    projectQueueBusy = false;
    renderProjectQueue();
  }
}

function queueProjectFiles(files) {
  const operation = projectFileProcessing.then(() => processProjectFiles([...files]));
  projectFileProcessing = operation.catch(error => {
    writeTerminal(`Dosyalar işlenemedi: ${error.message}`);
  });
  return operation;
}

async function loadAndRunProject() {
  if (!projectQueue.size || projectQueueBusy) return;
  el.projectRunButton.disabled = true;
  el.projectRunButton.textContent = "Proje hazırlanıyor…";
  try {
    const archive = new JSZip();
    for (const file of projectQueue.values()) {
      archive.file(file.name, file.binary ? decodeBase64(file.content) : file.content);
    }
    const combinedZip = await archive.generateAsync({ type: "blob", compression: "DEFLATE" });
    const importedFiles = await importZip(combinedZip, "project.zip");

    const entry = importedFiles.find(file => file.archivePath.split("/").at(-1).toLowerCase() === "package.json")
      || importedFiles.find(file => /(^|\/)index\.html$/i.test(file.archivePath) && !file.binary)
      || importedFiles.find(file => file.language === "HTML" && !file.binary)
      || importedFiles.find(file => PISTON_RUNTIMES[file.language] && !file.binary)
      || importedFiles.find(file => file.language === "JavaScript" && !file.binary)
      || importedFiles.find(file => !file.binary);

    projectQueue.clear();
    queuedZipCount = 0;
    renderProjectQueue();
    closeProjectModal();

    if (!entry) {
      writeTerminal("Dosyalar ZIP olarak birleştirildi, ancak çalıştırılabilir metin dosyası bulunamadı.");
      return;
    }

    openFile(entry.name);
    selectedRunMode = "zip";
    el.languageLabel.textContent = "ZIP Projesi";
    await runCode();
    writeTerminal(`${importedFiles.length} dosyalı birleştirilmiş proje yüklendi.`);
  } catch (error) {
    writeTerminal(`Proje ZIP'i hazırlanamadı: ${error.message}`);
    el.projectQueueSummary.textContent = `Proje hazırlanamadı: ${error.message}`;
  } finally {
    el.projectRunButton.textContent = "ZIP oluştur ve çalıştır";
    el.projectRunButton.disabled = projectQueue.size === 0 || projectQueueBusy;
  }
}

document.querySelector("#openProjectButton").addEventListener("click", openProjectModal);
document.querySelector("#closeProjectButton").addEventListener("click", closeProjectModal);
document.querySelector("#cancelProjectButton").addEventListener("click", closeProjectModal);
el.projectModal.addEventListener("click", event => {
  if (event.target === el.projectModal) closeProjectModal();
});
document.querySelector("#addProjectFilesButton").addEventListener("click", () => {
  document.querySelector("#projectFilesInput").click();
});
document.querySelector("#addProjectFolderButton").addEventListener("click", () => {
  document.querySelector("#projectFolderInput").click();
});
document.querySelector("#addProjectZipsButton").addEventListener("click", () => {
  document.querySelector("#projectZipsInput").click();
});
document.querySelector("#clearProjectQueueButton").addEventListener("click", () => {
  projectQueue.clear();
  queuedZipCount = 0;
  renderProjectQueue();
});
el.projectQueue.addEventListener("click", event => {
  const removeButton = event.target.closest("[data-remove]");
  if (!removeButton) return;
  projectQueue.delete(removeButton.dataset.remove);
  renderProjectQueue();
});

for (const inputId of ["projectFilesInput", "projectFolderInput", "projectZipsInput"]) {
  document.querySelector(`#${inputId}`).addEventListener("change", async event => {
    await queueProjectFiles([...event.target.files]);
    event.target.value = "";
  });
}

el.projectDropzone.addEventListener("dragenter", event => {
  event.preventDefault();
  event.stopPropagation();
  el.projectDropzone.classList.add("dragover");
});
el.projectDropzone.addEventListener("dragover", event => {
  event.preventDefault();
  event.stopPropagation();
});
el.projectDropzone.addEventListener("dragleave", event => {
  event.preventDefault();
  event.stopPropagation();
  if (!el.projectDropzone.contains(event.relatedTarget)) {
    el.projectDropzone.classList.remove("dragover");
  }
});
el.projectDropzone.addEventListener("drop", async event => {
  event.preventDefault();
  event.stopPropagation();
  el.projectDropzone.classList.remove("dragover");
  await queueProjectFiles([...(event.dataTransfer?.files || [])]);
});
el.projectRunButton.addEventListener("click", loadAndRunProject);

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
    imported.push(await readBrowserFile(file, file.webkitRelativePath || file.name));
  }
  if (imported.length) {
    addFilesToWorkspace(imported);
    openFile(imported[0].name);
    writeTerminal(`${imported.length} dosya eklendi.`);
  }
});

document.querySelector("#fileInput").addEventListener("change", async event => {
  const selectedFiles = [...event.target.files];
  const imported = await Promise.all(selectedFiles.map(file =>
    readBrowserFile(file, file.webkitRelativePath || file.name)
  ));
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
    await importZip(zipFile);
  } catch {
    writeTerminal("ZIP açılamadı: dosya bozuk veya desteklenmiyor.");
  }
  event.target.value = "";
});

document.querySelector("#newFileButton").addEventListener("click", () => {
  const requestedName = window.prompt("Dosya adı", "untitled.txt");
  if (!requestedName) return;
  const name = normalizeProjectPath(requestedName);
  if (!name) {
    writeTerminal("Geçersiz dosya yolu.");
    return;
  }
  if (getFile(name)) return openFile(name);
  const file = { name, language: extensionLanguage(name), content: "" };
  state.files.push(file);
  scheduleWebContainerFileSync(file);
  openFile(name);
});

extensionManager = initExtensions({
  files: () => state.files,
  language: () => getFile(state.activeFile)?.language,
  refresh: () => { setPreviewDocument(buildPreview()); },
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
  applyContributions: applyExtensionContributions
});

const initialFile = getFile(state.activeFile) || state.files[0];
if (initialFile) {
  openFile(initialFile.name);
} else {
  el.languageLabel.textContent = "Text";
  renderFiles();
  renderTabs();
  renderEditor();
}
setPreviewDocument(buildPreview());
