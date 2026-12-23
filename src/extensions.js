const KEY = "coderun.ext";
const THEMES = ["dracula", "monokai", "light"];
const PAIRS = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'", "`": "`" };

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
  modal.innerHTML = `<div class="ext-box" role="dialog" aria-label="Uzantılar"><div class="ext-head"><b>Uzantılar (${list.length})</b><input type="search" placeholder="Uzantı ara"><button data-x title="Kapat">×</button></div><div class="ext-list"></div></div>`;
  document.body.appendChild(modal);
  const search = modal.querySelector("input");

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

  modal.addEventListener("click", ev => {
    const t = ev.target;
    if (t === modal || "x" in t.dataset) return modal.classList.remove("open");
    if (t.dataset.run) { modal.classList.remove("open"); list.find(x => x[0] === t.dataset.run)[3](); return; }
    const id = t.dataset.id;
    if (!id) return;
    on[id] = !on[id];
    if (on[id] && THEMES.includes(id)) THEMES.filter(x => x !== id).forEach(x => (on[x] = false));
    apply();
  });
  search.addEventListener("input", render);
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
}
