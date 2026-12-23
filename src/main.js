import JSZip from "jszip";
import "./styles.css";
import { initExtensions } from "./extensions.js";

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
try {
  const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (saved?.files?.length) Object.assign(state, saved);
} catch {}
function save() {
  try {
    const { files, activeFile, openTabs } = state;
    localStorage.setItem(SAVE_KEY, JSON.stringify({ files, activeFile, openTabs }));
  } catch {}
}
window.addEventListener("beforeunload", save);

const suggestions = {
  JavaScript: [
    ["console.log", "Method"], ["const", "Keyword"], ["let", "Keyword"], ["function", "Keyword"],
    ["if", "Keyword"], ["else", "Keyword"], ["for", "Keyword"], ["while", "Keyword"],
    ["async", "Keyword"], ["await", "Keyword"], ["return", "Keyword"], ["document.querySelector", "DOM"],
    ["addEventListener", "Method"], ["setTimeout", "Method"], ["setInterval", "Method"]
  ],
  TypeScript: [
    ["interface", "Keyword"], ["type", "Keyword"], ["const", "Keyword"], ["let", "Keyword"],
    ["function", "Keyword"], ["async", "Keyword"], ["await", "Keyword"], ["public", "Keyword"],
    ["private", "Keyword"], ["readonly", "Keyword"], ["console.log", "Method"]
  ],
  Python: [
    ["print", "Function"], ["def", "Keyword"], ["class", "Keyword"], ["if", "Keyword"],
    ["elif", "Keyword"], ["else", "Keyword"], ["for", "Keyword"], ["while", "Keyword"],
    ["import", "Keyword"], ["from", "Keyword"], ["return", "Keyword"], ["range", "Function"],
    ["True", "Constant"], ["False", "Constant"], ["None", "Constant"]
  ],
  HTML: [
    ["div", "Tag"], ["span", "Tag"], ["section", "Tag"], ["main", "Tag"], ["header", "Tag"],
    ["footer", "Tag"], ["button", "Tag"], ["input", "Tag"], ["form", "Tag"], ["img", "Tag"],
    ["script", "Tag"], ["style", "Tag"], ["link", "Tag"], ["<!DOCTYPE html>", "Snippet"]
  ],
  CSS: [
    ["display", "Property"], ["position", "Property"], ["width", "Property"], ["height", "Property"],
    ["margin", "Property"], ["padding", "Property"], ["color", "Property"], ["background", "Property"],
    ["border", "Property"], ["border-radius", "Property"], ["font-size", "Property"],
    ["flex", "Property"], ["grid", "Property"], ["justify-content", "Property"], ["align-items", "Property"]
  ],
  Java: [
    ["public", "Keyword"], ["private", "Keyword"], ["class", "Keyword"], ["static", "Keyword"],
    ["void", "Keyword"], ["return", "Keyword"], ["if", "Keyword"], ["else", "Keyword"],
    ["for", "Keyword"], ["while", "Keyword"], ["System.out.println", "Method"]
  ],
  C: [
    ["int", "Type"], ["char", "Type"], ["float", "Type"], ["double", "Type"], ["void", "Type"],
    ["struct", "Keyword"], ["if", "Keyword"], ["else", "Keyword"], ["for", "Keyword"],
    ["while", "Keyword"], ["return", "Keyword"], ["printf", "Function"], ["scanf", "Function"]
  ],
  "C++": [
    ["int", "Type"], ["std::cout", "Method"], ["std::cin", "Method"], ["class", "Keyword"],
    ["public", "Keyword"], ["private", "Keyword"], ["void", "Keyword"], ["return", "Keyword"],
    ["for", "Keyword"], ["while", "Keyword"], ["vector", "Type"], ["auto", "Keyword"]
  ],
  "C#": [
    ["public", "Keyword"], ["private", "Keyword"], ["class", "Keyword"], ["static", "Keyword"],
    ["void", "Keyword"], ["return", "Keyword"], ["Console.WriteLine", "Method"], ["var", "Keyword"],
    ["async", "Keyword"], ["await", "Keyword"]
  ],
  Go: [
    ["package", "Keyword"], ["import", "Keyword"], ["func", "Keyword"], ["var", "Keyword"],
    ["const", "Keyword"], ["type", "Keyword"], ["struct", "Keyword"], ["if", "Keyword"],
    ["for", "Keyword"], ["range", "Keyword"], ["fmt.Println", "Function"]
  ],
  Rust: [
    ["fn", "Keyword"], ["let", "Keyword"], ["mut", "Keyword"], ["pub", "Keyword"],
    ["struct", "Keyword"], ["enum", "Keyword"], ["impl", "Keyword"], ["match", "Keyword"],
    ["for", "Keyword"], ["while", "Keyword"], ["println!", "Macro"]
  ],
  SQL: [
    ["SELECT", "Keyword"], ["FROM", "Keyword"], ["WHERE", "Keyword"], ["JOIN", "Keyword"],
    ["LEFT JOIN", "Keyword"], ["INSERT INTO", "Keyword"], ["UPDATE", "Keyword"], ["DELETE", "Keyword"],
    ["CREATE TABLE", "Keyword"], ["GROUP BY", "Keyword"], ["ORDER BY", "Keyword"]
  ]
};

const el = {
  editor: document.querySelector("#codeEditor"),
  lineNumbers: document.querySelector("#lineNumbers"),
  autocompleteMenu: document.querySelector("#autocompleteMenu"),
  fileTree: document.querySelector("#fileTree"),
  tabbar: document.querySelector("#tabbar"),
  languageButton: document.querySelector("#languageButton"),
  languageMenu: document.querySelector("#languageMenu"),
  languageLabel: document.querySelector("#languageLabel"),
  previewFrame: document.querySelector("#previewFrame"),
  previewPane: document.querySelector("#previewPane"),
  terminal: document.querySelector("#terminal"),
  terminalOutput: document.querySelector("#terminalOutput")
};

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
  el.editor.scrollTop = 0;
  el.editor.scrollLeft = 0;
  el.languageLabel.textContent = file.language;
  updateLineNumbers();
  renderFiles();
  renderTabs();
  closeAutocomplete();
  el.editor.readOnly = false;
  save();
}

function closeTab(name) {
  state.openTabs = state.openTabs.filter(tab => tab !== name);
  if (state.openTabs.length === 0) {
    state.activeFile = "";
    el.editor.value = "";
    el.editor.readOnly = true;
    closeAutocomplete();
  } else if (state.activeFile === name) {
    openFile(state.openTabs[state.openTabs.length - 1]);
  }
  renderTabs();
  renderFiles();
  updateLineNumbers();
  save();
}

function updateLineNumbers() {
  const content = el.editor.value;
  let count = 1;
  for (let index = 0; index < content.length; index++) {
    if (content.charCodeAt(index) === 10) count++;
  }
  state.lineCount = count;
  renderVisibleLineNumbers();
}

function renderVisibleLineNumbers() {
  const lineHeight = 21;
  const firstVisibleLine = Math.floor(el.editor.scrollTop / lineHeight);
  const visibleLineCount = Math.ceil(el.editor.clientHeight / lineHeight) + 2;
  const endLine = Math.min(state.lineCount || 1, firstVisibleLine + visibleLineCount);
  let lines = "";
  for (let line = firstVisibleLine + 1; line <= endLine; line++) {
    if (line > firstVisibleLine + 1) lines += "\n";
    lines += line;
  }
  el.lineNumbers.textContent = lines;
  el.lineNumbers.style.paddingTop = `${14 - (el.editor.scrollTop % lineHeight)}px`;
}

function getCurrentWord() {
  const cursor = el.editor.selectionStart;
  const beforeCursor = el.editor.value.slice(0, cursor);
  const match = beforeCursor.match(/[A-Za-z_<][A-Za-z0-9_.!<>]*$/);
  return match ? match[0] : "";
}

function closeAutocomplete() {
  el.autocompleteMenu.classList.remove("open");
  el.autocompleteMenu.innerHTML = "";
}

function showAutocomplete() {
  const file = getFile(state.activeFile);
  const language = file?.language || el.languageLabel.textContent;
  const word = getCurrentWord();
  if (!word || word.length < 1) return closeAutocomplete();

  const items = (suggestions[language] || suggestions.JavaScript || [])
    .filter(([label]) => label.toLowerCase().startsWith(word.toLowerCase()) && label.toLowerCase() !== word.toLowerCase())
    .slice(0, 8);
  if (!items.length) return closeAutocomplete();

  el.autocompleteMenu.innerHTML = items.map(([label, kind], index) => `
    <button class="autocomplete-item ${index === 0 ? "active" : ""}" data-label="${escapeHtml(label)}">
      <span>${escapeHtml(label)}</span>
      <span class="autocomplete-kind">${escapeHtml(kind)}</span>
    </button>
  `).join("");

  const line = el.editor.value.slice(0, el.editor.selectionStart).split("\n").length;
  const column = el.editor.selectionStart - el.editor.value.lastIndexOf("\n", el.editor.selectionStart - 1) - 1;
  el.autocompleteMenu.style.left = `${Math.min(52 + column * 8.42, el.editor.clientWidth - 230)}px`;
  el.autocompleteMenu.style.top = `${Math.min((line - el.editor.scrollTop / 21 + 1) * 21, el.editor.clientHeight - 210)}px`;
  el.autocompleteMenu.classList.add("open");

  el.autocompleteMenu.querySelectorAll(".autocomplete-item").forEach(button => {
    button.addEventListener("mousedown", event => {
      event.preventEventDefault?.();
      event.preventDefault();
      applySuggestion(button.dataset.label);
    });
  });
}

function applySuggestion(label) {
  const cursor = el.editor.selectionStart;
  const word = getCurrentWord();
  if (!word) return;
  const start = cursor - word.length;
  el.editor.setRangeText(label, start, cursor, "end");
  el.editor.dispatchEvent(new Event("input"));
  closeAutocomplete();
  el.editor.focus();
}

el.editor.addEventListener("input", event => {
  const file = getFile(state.activeFile);
  if (file) file.content = el.editor.value;
  save();
  updateLineNumbers();
  const inputType = event.inputType;
  if (inputType === "insertFromPaste" || inputType === "insertFromDrop") {
    closeAutocomplete();
  } else {
    showAutocomplete();
  }
});
el.editor.addEventListener("blur", closeAutocomplete);
el.editor.addEventListener("scroll", () => {
  renderVisibleLineNumbers();
});
el.editor.addEventListener("keydown", event => {
  if (event.key === "Escape" && el.autocompleteMenu.classList.contains("open")) {
    event.preventDefault();
    closeAutocomplete();
    return;
  }
  if ((event.key === "ArrowDown" || event.key === "ArrowUp") && el.autocompleteMenu.classList.contains("open")) {
    event.preventDefault();
    const items = [...el.autocompleteMenu.querySelectorAll(".autocomplete-item")];
    const i = items.findIndex(item => item.classList.contains("active"));
    items[i].classList.remove("active");
    items[(i + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].classList.add("active");
    return;
  }
  if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) closeAutocomplete();
  if ((event.key === "Tab" || event.key === "Enter") && el.autocompleteMenu.classList.contains("open")) {
    event.preventDefault();
    const active = el.autocompleteMenu.querySelector(".autocomplete-item.active");
    if (active) applySuggestion(active.dataset.label);
    return;
  }
  if (event.key === "Tab") {
    event.preventDefault();
    const start = el.editor.selectionStart;
    const end = el.editor.selectionEnd;
    el.editor.setRangeText("  ", start, end, "end");
    el.editor.dispatchEvent(new Event("input"));
  }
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
  if (file) file.language = option.dataset.language;
  el.languageMenu.classList.remove("open");
});
document.addEventListener("click", () => el.languageMenu.classList.remove("open"));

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
  el.terminalOutput.insertAdjacentHTML("beforeend", `\n${escapeHtml(event.data.coderun)}: ${escapeHtml(String(event.data.text))}`);
});

function showTerminal() {
  el.terminal.style.display = "";
  document.querySelector(".editor-pane").style.gridTemplateRows = "";
}

function runCode() {
  showTerminal();
  const file = getFile(state.activeFile);
  const language = file?.language || el.languageLabel.textContent;
  el.previewFrame.srcdoc = buildPreview();

  el.terminalOutput.innerHTML = `<span class="prompt">coderun$</span> ${escapeHtml(language)} programı çalıştırıldı\n<span class="prompt">✓</span> İşlem tamamlandı`;

  if (!["HTML", "CSS", "JavaScript", "TypeScript", "Markdown", "JSON", "XML", "YAML"].includes(language)) {
    el.terminalOutput.innerHTML = `<span class="prompt">coderun$</span> ${escapeHtml(language)}\n<span class="prompt">i</span> Bu dil tarayıcıda yerel olarak derlenmiyor. Kod dosyasını dışarı aktarın veya yerel derleyiciyle çalıştırın.\n<span class="prompt">✓</span> Dosya doğrulandı`;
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
      el.terminalOutput.textContent = "ZIP açılamadı";
      return;
    }
    el.terminalOutput.innerHTML = `<span class="prompt">coderun$</span> ZIP açıldı\n<span class="prompt">✓</span> Dosyalar çalışma alanına yüklendi`;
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
    el.terminalOutput.innerHTML = `<span class="prompt">coderun$</span> ${imported.length} dosya eklendi\n<span class="prompt">✓</span> Dosyalar çalışma alanına yüklendi`;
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
    el.terminalOutput.innerHTML = `<span class="prompt">coderun$</span> ${imported.length} dosya eklendi\n<span class="prompt">✓</span> Dosyalar çalışma alanına yüklendi`;
  }
  event.target.value = "";
});

document.querySelector("#zipInput").addEventListener("change", async event => {
  const zipFile = event.target.files[0];
  if (!zipFile) return;
  try {
    await importZip(zipFile, true);
  } catch {
    el.terminalOutput.textContent = "ZIP açılamadı: dosya bozuk veya desteklenmiyor";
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
  log: text => { showTerminal(); el.terminalOutput.textContent = text; },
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
