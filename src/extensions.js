import JSZip from "jszip";

const KEY = "coderun.ext";
const CONTRIBUTIONS_KEY = "coderun.safe-extension-contributions";
const THEMES = ["dracula", "monokai", "light"];
const PAIRS = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'", "`": "`" };
const MAX_VSIX_BYTES = 25 * 1024 * 1024;
const MAX_CONTRIBUTION_BYTES = 512 * 1024;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[char]);
}

function safeContributionPath(path) {
  return typeof path === "string" &&
    path.length <= 240 &&
    !path.startsWith("/") &&
    !path.includes("\\") &&
    !path.split("/").some(part => !part || part === "." || part === "..");
}

async function extractSafeContributions(file) {
  if (file.size > MAX_VSIX_BYTES) throw new Error("VSIX dosyası 25 MB sınırını aşıyor.");
  const zip = await JSZip.loadAsync(file, { checkCRC32: false, createFolders: false });
  const entries = Object.values(zip.files).filter(entry => !entry.dir);
  if (entries.length > 2000) throw new Error("VSIX içinde izin verilen dosya sayısı aşıldı.");
  const uncompressedSize = entries.reduce((sum, entry) => sum + (entry._data?.uncompressedSize || 0), 0);
  if (uncompressedSize > 60 * 1024 * 1024) throw new Error("VSIX açıldığında 60 MB sınırını aşıyor.");

  const readJson = async (path, limit = MAX_CONTRIBUTION_BYTES) => {
    if (!safeContributionPath(path)) throw new Error("VSIX katkı dosyası yolu geçersiz.");
    const entry = zip.file(path);
    if (!entry || entry._data?.uncompressedSize > limit) return undefined;
    const text = await entry.async("string");
    if (new Blob([text]).size > limit) throw new Error("VSIX JSON katkısı izin verilen boyutu aşıyor.");
    return JSON.parse(text);
  };
  const manifest = await readJson("extension/package.json");
  if (!manifest || typeof manifest.name !== "string") {
    throw new Error("VSIX içinde geçerli extension/package.json bulunamadı.");
  }
  const publisher = typeof manifest.publisher === "string" ? manifest.publisher : "local";
  const extensionId = `${publisher}.${manifest.name}`.slice(0, 180);
  const contributions = manifest.contributes && typeof manifest.contributes === "object"
    ? manifest.contributes
    : {};
  const themes = [];
  for (const contribution of Array.isArray(contributions.themes) ? contributions.themes.slice(0, 20) : []) {
    if (!safeContributionPath(contribution.path) || !contribution.path.endsWith(".json")) continue;
    const theme = await readJson(`extension/${contribution.path}`);
    if (!theme || typeof theme !== "object") continue;
    themes.push({
      label: String(contribution.label || "Extension theme").slice(0, 100),
      uiTheme: String(contribution.uiTheme || "vs-dark").slice(0, 32),
      colors: theme.colors && typeof theme.colors === "object" ? theme.colors : {},
      tokenColors: Array.isArray(theme.tokenColors) ? theme.tokenColors.slice(0, 2000) : []
    });
  }

  const snippets = [];
  for (const contribution of Array.isArray(contributions.snippets) ? contributions.snippets.slice(0, 20) : []) {
    if (!safeContributionPath(contribution.path) || !contribution.path.endsWith(".json")) continue;
    const source = await readJson(`extension/${contribution.path}`);
    if (!source || typeof source !== "object" || Array.isArray(source)) continue;
    const items = Object.entries(source).slice(0, 500).flatMap(([name, value]) => {
      if (!value || typeof value !== "object") return [];
      const prefixes = Array.isArray(value.prefix) ? value.prefix : [value.prefix];
      const body = Array.isArray(value.body) ? value.body.join("\n") : value.body;
      if (!prefixes.some(prefix => typeof prefix === "string") || typeof body !== "string" || body.length > 20_000) return [];
      return [{
        name: name.slice(0, 120),
        prefixes: prefixes.filter(prefix => typeof prefix === "string").slice(0, 10).map(prefix => prefix.slice(0, 120)),
        body,
        description: String(value.description || "").slice(0, 500)
      }];
    });
    const languages = Array.isArray(contribution.languages)
      ? contribution.languages.filter(language => typeof language === "string").slice(0, 20)
      : typeof contribution.language === "string" ? [contribution.language] : [];
    if (items.length && languages.length) snippets.push({ languages, items });
  }

  if (!themes.length && !snippets.length) {
    throw new Error("Bu VSIX içinde desteklenen JSON tema veya snippet katkısı yok.");
  }
  return {
    id: extensionId,
    displayName: String(manifest.displayName || manifest.name).slice(0, 160),
    version: String(manifest.version || "").slice(0, 40),
    themes,
    snippets
  };
}

export function initExtensions(api) {
  const ed = document.querySelector("#codeEditor");
  let on = {};
  try { on = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}

  const changed = () => ed.dispatchEvent(new Event("input"));
  const put = (text, s = ed.selectionStart, e = ed.selectionEnd, mode = "end") => {
    ed.focus(); ed.setRangeText(text, s, e, mode); changed();
  };
  // Seçim varsa seçimi, yoksa tüm dosyayı dönüştürür
  const transform = fn => {
    let s = ed.selectionStart, e = ed.selectionEnd;
    if (s === e) { s = 0; e = ed.value.length; }
    put(fn(ed.value.slice(s, e)), s, e, "select");
  };
  const lineRange = () => {
    const s = ed.value.lastIndexOf("\n", ed.selectionStart - 1) + 1;
    let e = ed.value.indexOf("\n", ed.selectionEnd);
    if (e < 0) e = ed.value.length;
    return [s, e];
  };

  const list = [
    ["dracula", "Dracula Teması", "Mor tonlu koyu tema"],
    ["monokai", "Monokai Teması", "Klasik sıcak tema"],
    ["light", "Açık Tema", "Aydınlık editör"],
    ["brackets", "Auto Close Brackets", "Parantez ve tırnakları kapatır"],
    ["indent", "Auto Indent", "Enter'da girintiyi korur"],
    ["wrap", "Word Wrap", "Uzun satırları kaydırır (satır numarası gizlenir)"],
    ["status", "Status Bar", "Satır, sütun, kelime ve karakter sayısı"],
    ["live", "Live Server", "Yazdıkça önizlemeyi yeniler"],
    ["zen", "Zen Modu", "Yalnızca editör"],
    ["format", "JSON Formatter", "JSON'u düzenler", () => {
      try { transform(t => JSON.stringify(JSON.parse(t), null, 2)); } catch (err) { api.log("Geçersiz JSON: " + err.message); }
    }],
    ["trim", "Trailing Spaces", "Satır sonu boşluklarını siler", () => transform(t => t.replace(/[ \t]+$/gm, ""))],
    ["sort", "Sort Lines", "Satırları alfabetik sıralar", () => transform(t => t.split("\n").sort((a, b) => a.localeCompare(b, "tr")).join("\n"))],
    ["upper", "BÜYÜK HARF", "Seçimi büyütür", () => transform(t => t.toLocaleUpperCase("tr"))],
    ["lower", "küçük harf", "Seçimi küçültür", () => transform(t => t.toLocaleLowerCase("tr"))],
    ["comment", "Comment Toggle", "Satırları yorum yapar / açar", () => {
      const [s, e] = lineRange();
      const lang = api.language();
      const [a, b] = lang === "HTML" || lang === "XML" || lang === "Markdown" ? ["<!-- ", " -->"]
        : lang === "CSS" ? ["/* ", " */"] : ["Python", "Ruby", "YAML"].includes(lang) ? ["# ", ""]
        : lang === "SQL" ? ["-- ", ""] : ["// ", ""];
      const lines = ed.value.slice(s, e).split("\n");
      const off = lines.every(l => l.trimStart().startsWith(a.trim()));
      put(lines.map(l => {
        if (!off) return a + l + b;
        let out = l.replace(a.trim(), "").replace(/^(\s*) /, "$1");
        return b ? out.replace(new RegExp("\\s?" + b.trim().replace(/[*]/g, "\\*") + "$"), "") : out;
      }).join("\n"), s, e, "select");
    }],
    ["dup", "Duplicate Line", "Satırı çoğaltır", () => { const [s, e] = lineRange(); put("\n" + ed.value.slice(s, e), e, e); }],
    ["replace", "Find & Replace", "Dosyada bul ve değiştir", () => {
      const find = prompt("Bulunacak metin"); if (!find) return;
      const next = prompt("Yeni metin", ""); if (next === null) return;
      const n = ed.value.split(find).length - 1;
      if (n) put(ed.value.split(find).join(next), 0, ed.value.length);
      api.log(`${n} eşleşme değiştirildi`);
    }],
    ["todo", "TODO Finder", "Tüm dosyalarda TODO/FIXME arar", () => {
      const hits = api.files().flatMap(f => f.content.split("\n").map((l, i) => /TODO|FIXME/.test(l) ? `${f.name}:${i + 1}  ${l.trim()}` : null).filter(Boolean));
      api.log(hits.join("\n") || "TODO bulunamadı");
    }],
    ["uuid", "UUID Generator", "İmlece UUID ekler", () => put(crypto.randomUUID())],
    ["download", "ZIP İndir", "Projeyi ZIP olarak indirir", () => api.download()]
  ];

  const bar = document.createElement("div");
  bar.className = "status-bar";
  document.body.appendChild(bar);
  const status = () => {
    const before = ed.value.slice(0, ed.selectionStart).split("\n");
    const words = ed.value.trim() ? ed.value.trim().split(/\s+/).length : 0;
    bar.textContent = `Satır ${before.length}, Sütun ${before.at(-1).length + 1} · ${words} kelime · ${ed.value.length} karakter`;
  };

  const modal = document.createElement("div");
  modal.className = "ext-modal";
  modal.innerHTML = `<div class="ext-box" role="dialog" aria-label="Uzantılar">
    <div class="ext-head"><b>Uzantılar (${list.length})</b><input type="search" placeholder="Yerel araçlarda ara"><button data-x title="Kapat">×</button></div>
    <section class="ext-marketplace">
      <form class="ext-market-search"><input type="search" placeholder="Open VSX uzantısı ara" aria-label="Open VSX uzantısı ara"><button type="submit">Ara</button></form>
      <div class="ext-market-status" role="status">Open VSX kataloğunda arama yapabilir veya .vsix dosyası seçebilirsin.</div>
      <div class="ext-market-results"></div>
      <div class="ext-vsix-row"><button type="button" data-vsix>VSIX dosyası seç</button><input type="file" accept=".vsix,application/zip" hidden></div>
      <small>Yalnızca JSON tema/snippet katkıları uygulanır. Uzantıların JavaScript'i, komutları ve çalıştırılabilir kodları etkinleştirilmez.</small>
    </section>
    <div class="ext-list"></div>
  </div>`;
  document.body.appendChild(modal);
  const search = modal.querySelector("input");
  const marketSearch = modal.querySelector(".ext-market-search");
  const marketQuery = marketSearch.querySelector("input");
  const marketStatus = modal.querySelector(".ext-market-status");
  const marketResults = modal.querySelector(".ext-market-results");
  const vsixInput = modal.querySelector('input[type="file"]');
  let marketplaceExtensions = [];

  const readSavedContributions = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(CONTRIBUTIONS_KEY) || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch (error) {
      api.log(`Saklanan güvenli uzantı verileri okunamadı: ${error.message}`);
      return [];
    }
  };
  const saveContribution = contribution => {
    const saved = readSavedContributions().filter(item => item.id !== contribution.id);
    saved.push(contribution);
    const serialized = JSON.stringify(saved);
    if (serialized.length > 2_000_000) throw new Error("Güvenli uzantı verileri tarayıcı saklama sınırını aşıyor.");
    localStorage.setItem(CONTRIBUTIONS_KEY, serialized);
    api.applyContributions(contribution, true);
    marketStatus.textContent = `${contribution.displayName} için güvenli tema/snippet katkıları yüklendi.`;
  };
  const searchMarketplace = async event => {
    event?.preventDefault();
    const query = marketQuery.value.trim();
    if (query.length < 2) {
      marketStatus.textContent = "Arama için en az 2 karakter yaz.";
      marketResults.replaceChildren();
      return;
    }
    marketStatus.textContent = "Open VSX aranıyor…";
    marketResults.replaceChildren();
    try {
      const response = await fetch(`/api/extensions/search?query=${encodeURIComponent(query)}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
      marketplaceExtensions = Array.isArray(result.extensions) ? result.extensions : [];
      marketResults.innerHTML = marketplaceExtensions.map((extension, index) => `
        <article class="ext-market-item">
          <div><b>${escapeHtml(extension.displayName || `${extension.namespace}.${extension.name}`)}</b>
          <small>${escapeHtml(extension.namespace)} · v${escapeHtml(extension.version)} · ${Number(extension.downloadCount || 0).toLocaleString("tr-TR")} indirme</small>
          <p>${escapeHtml(extension.description || "")}</p></div>
          <button type="button" data-market-index="${index}">Güvenli yükle</button>
        </article>`).join("");
      marketStatus.textContent = marketplaceExtensions.length
        ? `${marketplaceExtensions.length} Open VSX sonucu.`
        : "Sonuç bulunamadı.";
    } catch (error) {
      marketStatus.textContent = `Open VSX araması başarısız: ${error.message}`;
    }
  };
  const downloadAndInstall = async extension => {
    marketStatus.textContent = `${extension.namespace}.${extension.name} indiriliyor…`;
    const params = new URLSearchParams({
      namespace: extension.namespace,
      name: extension.name,
      version: extension.version
    });
    try {
      const response = await fetch(`/api/extensions/download?${params}`);
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || `HTTP ${response.status}`);
      }
      const blob = await response.blob();
      if (blob.size > MAX_VSIX_BYTES) throw new Error("VSIX dosyası 25 MB sınırını aşıyor.");
      const contribution = await extractSafeContributions(new File([blob], `${extension.name}.vsix`));
      saveContribution(contribution);
    } catch (error) {
      marketStatus.textContent = `Uzantı yüklenemedi: ${error.message}`;
    }
  };

  const render = () => {
    const q = search.value.toLocaleLowerCase("tr");
    modal.querySelector(".ext-list").innerHTML = list
      .filter(x => (x[1] + x[2]).toLocaleLowerCase("tr").includes(q))
      .map(([id, name, desc, run]) => `<div class="ext-item"><div><b>${name}</b><small>${desc}</small></div>
        ${run && on[id] ? `<button data-run="${id}">Çalıştır</button>` : ""}
        <button data-id="${id}" class="${on[id] ? "installed" : ""}">${on[id] ? "Kaldır" : "Yükle"}</button></div>`).join("");
  };
  const apply = () => {
    THEMES.forEach(t => document.body.classList.toggle("theme-" + t, !!on[t]));
    ["wrap", "status", "zen"].forEach(c => document.body.classList.toggle("x-" + c, !!on[c]));
    ed.wrap = on.wrap ? "soft" : "off";
    api.setTheme(on.light ? "light" : on.dracula ? "dracula" : on.monokai ? "monokai" : "vs-dark");
    api.setWordWrap(!!on.wrap);
    api.setAutoClosing(!!on.brackets);
    api.setAutoIndent(!!on.indent);
    try { localStorage.setItem(KEY, JSON.stringify(on)); } catch {}
    status(); render();
  };

  modal.addEventListener("click", async ev => {
    const t = ev.target;
    if (t === modal || "x" in t.dataset) return modal.classList.remove("open");
    if (t.closest("[data-vsix]")) {
      vsixInput.click();
      return;
    }
    const marketplaceButton = t.closest("[data-market-index]");
    if (marketplaceButton) {
      const extension = marketplaceExtensions[Number(marketplaceButton.dataset.marketIndex)];
      if (extension) await downloadAndInstall(extension);
      return;
    }
    if (t.dataset.run) { modal.classList.remove("open"); list.find(x => x[0] === t.dataset.run)[3](); return; }
    const id = t.dataset.id;
    if (!id) return;
    on[id] = !on[id];
    if (on[id] && THEMES.includes(id)) THEMES.filter(x => x !== id).forEach(x => (on[x] = false));
    apply();
  });
  search.addEventListener("input", render);
  marketSearch.addEventListener("submit", searchMarketplace);
  vsixInput.addEventListener("change", async () => {
    const file = vsixInput.files?.[0];
    if (!file) return;
    marketStatus.textContent = `${file.name} inceleniyor…`;
    try {
      saveContribution(await extractSafeContributions(file));
    } catch (error) {
      marketStatus.textContent = `VSIX yüklenemedi: ${error.message}`;
    } finally {
      vsixInput.value = "";
    }
  });
  document.querySelector("#extensionsButton").addEventListener("click", () => { modal.classList.add("open"); search.focus(); });
  document.addEventListener("keydown", ev => { if (ev.key === "Escape") modal.classList.remove("open"); });

  let timer;
  ed.addEventListener("input", () => {
    status();
    if (on.live) { clearTimeout(timer); timer = setTimeout(api.refresh, 500); }
  });
  ["keyup", "click"].forEach(n => ed.addEventListener(n, status));
  ed.addEventListener("keydown", ev => {
    if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.isComposing) return;
    const s = ed.selectionStart, e = ed.selectionEnd;
    if (on.brackets && s === e && ")]}\"'`".includes(ev.key) && ed.value[s] === ev.key) {
      ev.preventDefault(); ed.setSelectionRange(s + 1, s + 1);
    } else if (on.brackets && PAIRS[ev.key]) {
      // Kelime içindeki kesme işaretini eşleme (ör. Kod'u)
      if (ev.key === "'" && s === e && /\p{L}/u.test(ed.value[s - 1] || "")) return;
      ev.preventDefault();
      const sel = ed.value.slice(s, e);
      put(ev.key + sel + PAIRS[ev.key]);
      ed.setSelectionRange(s + 1, s + 1 + sel.length);
    } else if (on.indent && ev.key === "Enter") {
      ev.preventDefault();
      const line = ed.value.slice(ed.value.lastIndexOf("\n", s - 1) + 1, s);
      put("\n" + line.match(/^\s*/)[0] + (/[{[(:]$/.test(line) ? "  " : ""));
    }
  });
  apply();
  return {
    applySavedContributions() {
      readSavedContributions().forEach(contribution => {
        try {
          api.applyContributions(contribution, false);
        } catch (error) {
          api.log(`Saklanan uzantı katkısı uygulanamadı: ${error.message}`);
        }
      });
    }
  };
}
