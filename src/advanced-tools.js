import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { instrumentJavaScript } from "./debugging.js";
const STYLE = `
.cr-advanced-toolbar{display:flex;align-items:center;gap:5px;flex-wrap:wrap;padding:5px 8px;background:#0b0d10;border-bottom:1px solid #252a32}
.cr-advanced-toolbar button,.cr-advanced-toolbar select{height:27px;border:1px solid #303640;border-radius:5px;background:#171a20;color:#cbd1db;padding:0 8px;font-size:11px}
.cr-advanced-toolbar button[aria-pressed="true"]{border-color:#a7ef45;color:#a7ef45}
.cr-split-host{display:none;grid-template-columns:1fr 1fr;min-height:0;height:100%;border-top:1px solid #303640}
.cr-split-host.open{display:grid}.cr-split-editor{min-width:0;min-height:0}.cr-split-editor+ .cr-split-editor{border-left:1px solid #303640}
.cr-breakpoint-glyph{background:#e05252;border-radius:50%;width:9px!important;height:9px!important;margin-left:5px}
.cr-github-panel{position:fixed;z-index:500;inset:0;display:none;place-items:center;background:#000b;padding:16px}.cr-github-panel.open{display:grid}
.cr-github-card{width:min(560px,100%);max-height:90vh;overflow:auto;background:#11151b;border:1px solid #303640;border-radius:12px;padding:18px;color:#e8ebf0}
.cr-github-card h2{margin:0 0 8px;font-size:17px}.cr-github-card label{display:grid;gap:5px;margin:10px 0;font-size:12px;color:#aeb7c4}
.cr-github-card input,.cr-github-card textarea{width:100%;box-sizing:border-box;background:#090c10;color:#fff;border:1px solid #343b47;border-radius:6px;padding:9px}
.cr-github-actions{display:flex;gap:7px;flex-wrap:wrap}.cr-github-actions button{background:#a7ef45;color:#111;border:0;border-radius:6px;padding:8px 12px;font-weight:700}
.cr-github-status{white-space:pre-wrap;overflow-wrap:anywhere;color:#b6c0ce;font-size:12px;max-height:220px;overflow:auto}
.editor-pane:has(.cr-advanced-toolbar){grid-template-rows:44px 36px minmax(200px,1fr) 150px}.terminal:has(.cr-terminal-tabs) .terminal-output{height:calc(100% - 69px)}
.cr-terminal-tabs{display:flex;gap:4px;padding:4px 8px;background:#0d0f13;border-bottom:1px solid #252a32}.cr-terminal-tabs button{border:0;border-radius:4px;background:#191d24;color:#aeb7c4;padding:4px 9px;font-size:11px}.cr-terminal-tabs button.active{background:#303a2a;color:#b7f36a}
`;
export function initAdvancedTools({getEditor,getMonaco,getFiles,getActiveFile,onTerminal,refreshPreview,onOpenFile,startTerminal,onThemeChange}) {
  const style=document.createElement("style");style.textContent=STYLE;document.head.append(style);
  const top=document.querySelector(".top-actions");
  const editorPane=document.querySelector(".editor-pane");
  const shell=document.querySelector(".editor-shell");
  if(!top||!editorPane||!shell)return {setActiveFile(){}};
  const toolbar=document.createElement("div");toolbar.className="cr-advanced-toolbar";
  toolbar.innerHTML=`
    <button data-action="minimap" aria-pressed="true" title="Minimap">Minimap</button>
    <button data-action="split" aria-pressed="false" title="Bölünmüş editör">Bölünmüş editör</button>
    <button data-action="debug" aria-pressed="false" title="JavaScript debugger: F12 ile değişkenleri incele, F10/F11 ile adımla">JS Debugger</button>
    <select data-action="theme" aria-label="Editör teması"><option value="vs-dark">Dark tema</option><option value="vs">Açık tema</option><option value="hc-black">Yüksek kontrast</option><option value="dracula">Dracula</option><option value="monokai">Monokai</option></select>
    <button data-action="github">GitHub</button>
    <button data-action="terminal">+ Terminal</button>
  `;
  editorPane.insertBefore(toolbar,shell);
  const split=document.createElement("div");split.className="cr-split-host";
  split.innerHTML='<div class="cr-split-editor" id="crSplitLeft"></div><div class="cr-split-editor" id="crSplitRight"></div>';
  shell.after(split);
  let splitEditors=[],breakpoints=new Map(),debugMode=false,minimap=true,activeModel=null;
  const github=document.createElement("div");github.className="cr-github-panel";
  github.innerHTML=`<section class="cr-github-card"><h2>GitHub kaynak kontrolü</h2>
    <p>Token bu oturumda tutulur, tarayıcı depolamasına yazılmaz. Fine-grained token için Contents: Read and write izni gerekir.</p>
    <label>Personal access token<input type="password" data-git="token" autocomplete="off"></label>
    <label>Depo (owner/repo)<input data-git="repo" placeholder="owner/repository"></label>
    <label>Branch<input data-git="branch" value="main"></label>
    <label>Commit mesajı<input data-git="message" value="Update from CodeRun"></label>
    <div class="cr-github-actions"><button data-git-action="compare">Değişiklikleri kontrol et</button><button data-git-action="push">Commit ve push</button><button data-git-action="close">Kapat</button></div>
    <p class="cr-github-status" role="status">Yerel dosyalar GitHub'a gönderilmeden önce kontrol edilir.</p></section>`;
  document.body.append(github);
  const $=(s,root=document)=>root.querySelector(s);
  const status=$(".cr-github-status",github);
  let githubToken="";
  function createSplit(model){
    const api=getMonaco();if(!api||!model)return;
    splitEditors.forEach(e=>e.dispose());splitEditors=[];
    for(const id of ["crSplitLeft","crSplitRight"]){
      splitEditors.push(api.editor.create(document.getElementById(id),{
        model,theme:api.editor.getTheme(),automaticLayout:true,minimap:{enabled:false},
        fontSize:13,scrollBeyondLastLine:false
      }));
    }
    splitEditors[1].revealLineInCenter(Math.max(1,getEditor()?.getPosition()?.lineNumber||1));
  }
  function setModel(model){
    activeModel=model;
    getEditor()?.updateOptions({minimap:{enabled:minimap},glyphMargin:debugMode});
    attachBreakpointHandler();
    renderBreakpoints();
    if(split.classList.contains("open"))createSplit(model);
  }
  function setMinimap(value){minimap=value;getEditor()?.updateOptions({minimap:{enabled:value}});toolbar.querySelector('[data-action="minimap"]').setAttribute("aria-pressed",String(value));}
  function setTheme(value){
    if(typeof onThemeChange==="function")onThemeChange(value);
    else getMonaco()?.editor.setTheme(value);
    toolbar.querySelector('[data-action="theme"]').value=value;
    splitEditors.forEach(e=>e.updateOptions({}));
  }

  toolbar.addEventListener("click",async event=>{
    const button=event.target.closest("button[data-action]");if(!button)return;
    const action=button.dataset.action;
    if(action==="minimap")setMinimap(!minimap);
    if(action==="split"){
      const open=!split.classList.contains("open");split.classList.toggle("open",open);shell.style.display=open?"none":"";
      button.setAttribute("aria-pressed",String(open));
      if(open)createSplit(activeModel);
      else{splitEditors.forEach(e=>e.dispose());splitEditors=[];}
    }
    if(action==="debug"){
      debugMode=!debugMode;button.setAttribute("aria-pressed",String(debugMode));
      getEditor()?.updateOptions({glyphMargin:debugMode});
      renderBreakpoints();
      onTerminal(debugMode?"JavaScript breakpoint modu açık. Kırmızı noktaları koy, ardından Önizlemeyi çalıştır. Tarayıcı geliştirici araçları açıkken kod duraklar; F10/F11 ile adımla, Scope/Console ile değişkenleri incele.":"Breakpoint modu kapalı.");
    }
    if(action==="github")github.classList.add("open");
    if(action==="terminal")addTerminal();
  });
  toolbar.querySelector('[data-action="theme"]').addEventListener("change",e=>setTheme(e.target.value));
  let terminalNumber=0;
  let mainTerminalTab;
  function addTerminal(){
    const host=document.querySelector("#terminalOutput");if(!host)return;
    let tabs=document.querySelector(".cr-terminal-tabs");
    if(!tabs){
      tabs=document.createElement("div");tabs.className="cr-terminal-tabs";host.before(tabs);
      mainTerminalTab=document.createElement("button");mainTerminalTab.textContent="Ana Terminal";mainTerminalTab.classList.add("active");tabs.append(mainTerminalTab);
      mainTerminalTab.addEventListener("click",()=>{
        [...tabs.children].forEach(x=>x.classList.toggle("active",x===mainTerminalTab));
        host.style.display="";
        document.querySelectorAll("[data-cr-terminal-pane]").forEach(x=>x.style.display="none");
      });
    }
    const tab=document.createElement("button");tab.textContent="Terminal "+(++terminalNumber);tabs.append(tab);
    const pane=document.createElement("div");pane.dataset.crTerminalPane="true";
    pane.style.cssText="height:100%;min-height:90px;display:none;background:#090a0c;";
    host.after(pane);
    const term=new Terminal({convertEol:true,disableStdin:false,fontFamily:'"SFMono-Regular",Consolas,monospace',fontSize:12,theme:{background:"#090a0c",foreground:"#b9bec7",cursor:"#a7ef45"}});
    const fit=new FitAddon();term.loadAddon(fit);term.open(pane);fit.fit();
    const activate=()=>{
      [...tabs.children].forEach(x=>x.classList.toggle("active",x===tab));
      host.style.display="none";
      document.querySelectorAll("[data-cr-terminal-pane]").forEach(x=>x.style.display="none");
      pane.style.display="block";fit.fit();term.focus();
    };
    tab.addEventListener("click",activate);
    const resize=new ResizeObserver(()=>{if(pane.style.display!=="none")fit.fit();});resize.observe(pane);
    activate();
    term.attachCustomKeyEventHandler(e => !((e.ctrlKey || e.metaKey) && e.code === "KeyV"));
    term.writeln("CodeRun terminal "+terminalNumber);
    if(typeof startTerminal==="function"){
      Promise.resolve(startTerminal(term)).catch(error=>term.writeln("\\r\\nTerminal başlatılamadı: "+error.message));
    }else term.writeln("Node.js terminal bağlantısı kullanılamıyor.");
  }

  const editorHost=document.querySelector("#monacoMount");
  editorHost?.addEventListener("click",()=>{});
  function breakpointKey(){
    return getActiveFile()?.name || getEditor()?.getModel()?.uri?.toString() || "";
  }
  function renderBreakpoints(){
    const editor=getEditor(),model=editor?.getModel(),api=getMonaco();
    if(!editor||!model||!api)return;
    const set=breakpoints.get(breakpointKey())||new Set();
    editor.__crBreakDecorations=editor.deltaDecorations(editor.__crBreakDecorations||[],[...set].map(line=>({
      range:new api.Range(line,1,line,1),
      options:{isWholeLine:false,glyphMarginClassName:"cr-breakpoint-glyph",glyphMarginHoverMessage:{value:"Breakpoint · çalıştırınca tarayıcı debugger'ı duraklatır"}}
    })));
  }
  function attachBreakpointHandler(){
    const editor=getEditor();if(!editor||editor.__crBreakpointHandler)return;
    editor.__crBreakpointHandler=true;
    editor.onMouseDown(e=>{
      if(!debugMode||e.target.type!==getMonaco()?.editor.MouseTargetType.GUTTER_GLYPH_MARGIN)return;
      const line=e.target.position?.lineNumber;if(!line)return;
      const key=breakpointKey();
      const set=breakpoints.get(key)||new Set();
      set.has(line)?set.delete(line):set.add(line);breakpoints.set(key,set);
      renderBreakpoints();
      onTerminal((set.has(line)?"Breakpoint eklendi: ":"Breakpoint kaldırıldı: ")+key+":"+line);
    });
    editor.onDidChangeModel(()=>renderBreakpoints());
  }
  function instrumentSource(fileName,source){
    const lines=breakpoints.get(fileName);
    return instrumentJavaScript(source,lines?[...lines]:[]);
  }

  const observer=new MutationObserver(()=>attachBreakpointHandler());observer.observe(editorHost,{childList:true,subtree:true});
  async function githubAction(action){
    const input=k=>$('[data-git="'+k+'"]',github)?.value.trim()||"";
    const token=input("token"),repo=input("repo"),branch=input("branch")||"main";
    if(!token||! /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)){status.textContent="Geçerli token ve owner/repo gir.";return;}
    githubToken=token;status.textContent="GitHub deposu kontrol ediliyor…";
    const headers={Authorization:"Bearer "+githubToken,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"};
    try{
      const base="https://api.github.com/repos/"+repo;
      // ZIP açıksa yalnızca o proje, ZIP içindeki yollarıyla; değilse tekil dosyalar
      const root=getActiveFile()?.projectArchive||"";
      let repoFiles=getFiles().filter(f=>(f.projectArchive||"")===root);
      if(root){
        repoFiles=repoFiles.map(f=>({...f,name:f.archivePath}));
        const top=repoFiles[0]?.name.split("/")[0]+"/";
        if(repoFiles.every(f=>f.name.startsWith(top)))repoFiles=repoFiles.map(f=>({...f,name:f.name.slice(top.length)}));
      }
      const isSecret=path=>/(^|\/)\.env(\.(?!example$)[^/]*)?$/i.test(path);
      repoFiles=repoFiles.filter(f=>!isSecret(f.name));
      if(!repoFiles.length)throw new Error("Gönderilecek dosya yok.");
      const ref=await fetch(base+"/git/ref/heads/"+encodeURIComponent(branch),{headers});
      if(!ref.ok)throw new Error("Branch okunamadı ("+ref.status+").");
      const refData=await ref.json(),head=refData.object.sha;
      if(action==="compare"){
        const local=repoFiles;
        const tree=await fetch(base+"/git/trees/"+head+"?recursive=1",{headers}).then(r=>r.json());
        const remoteMap=new Map((tree.tree||[]).filter(x=>x.type==="blob").map(x=>[x.path,x]));
        const changed=[];
        for(const file of local){
          const remote=remoteMap.get(file.name);
          if(!remote){changed.push("Yeni: "+file.name);continue;}
          const bytes=file.binary?Uint8Array.from(atob(file.content),ch=>ch.charCodeAt(0)):new TextEncoder().encode(file.content);
          const prefix=new TextEncoder().encode("blob "+bytes.length+"\0");
          const payload=new Uint8Array(prefix.length+bytes.length);payload.set(prefix);payload.set(bytes,prefix.length);
          const digest=new Uint8Array(await crypto.subtle.digest("SHA-1",payload));
          const sha=[...digest].map(n=>n.toString(16).padStart(2,"0")).join("");
          if(sha!==remote.sha)changed.push("Değişti: "+file.name);
        }
        const onlyRemote=[...remoteMap.keys()].filter(path=>!local.some(file=>file.name===path));
        status.textContent="Yerel dosya: "+local.length+"\nDepodaki dosya: "+remoteMap.size+"\nFarklı/yeni: "+(changed.join("\n")||"yok")+"\nYalnızca depoda: "+(onlyRemote.join(", ")||"yok");
        return;
      }
      const treeInfo=await fetch(base+"/git/trees/"+head+"?recursive=1",{headers});
      if(!treeInfo.ok)throw new Error("Depo dosya listesi okunamadı ("+treeInfo.status+").");
      const tree=await treeInfo.json();
      const names=new Set(repoFiles.map(f=>f.name));
      const preview=list=>list.slice(0,15).join("\n")+(list.length>15?"\n… ve "+(list.length-15)+" dosya daha":"");
      if(!window.confirm(repo+" / "+branch+" dalına "+repoFiles.length+" dosya gönderilecek (.env dosyaları hariç):\n\n"+preview([...names])+"\n\nDevam edilsin mi?")){status.textContent="Push iptal edildi.";return;}
      // Silme yalnızca tam ZIP projesinde, ayrı onayla
      const onlyRemote=root&&!tree.truncated?(tree.tree||[]).filter(x=>x.type==="blob"&&!names.has(x.path)&&!isSecret(x.path)):[];
      const removals=onlyRemote.length&&window.confirm("Bu "+onlyRemote.length+" dosya yalnızca depoda var:\n\n"+preview(onlyRemote.map(x=>x.path))+"\n\nDepodan SİLİNSİN Mİ?\nTamam: sil. İptal: depoda kalsın.")
        ?onlyRemote.map(x=>({path:x.path,mode:x.mode,type:"blob",sha:null})):[];
      const entries=[];
      for(const file of repoFiles){
        const blob=await fetch(base+"/git/blobs",{method:"POST",headers,body:JSON.stringify({content:file.content,encoding:file.binary?"base64":"utf-8"})});
        if(!blob.ok)throw new Error("Blob oluşturulamadı: "+file.name);
        const b=await blob.json();
        const mode=(tree.tree||[]).find(x=>x.path===file.name)?.mode||"100644";
        entries.push({path:file.name,mode,type:"blob",sha:b.sha});
      }
      const treeRes=await fetch(base+"/git/trees",{method:"POST",headers,body:JSON.stringify({base_tree:tree.sha,tree:[...entries,...removals]})});
      if(!treeRes.ok)throw new Error("Git tree oluşturulamadı.");
      const treeData=await treeRes.json();
      const commitRes=await fetch(base+"/git/commits",{method:"POST",headers,body:JSON.stringify({message:input("message")||"Update from CodeRun",tree:treeData.sha,parents:[head]})});
      if(!commitRes.ok)throw new Error("Commit oluşturulamadı.");
      const commit=await commitRes.json();
      const update=await fetch(base+"/git/refs/heads/"+encodeURIComponent(branch),{method:"PATCH",headers,body:JSON.stringify({sha:commit.sha,force:false})});
      if(!update.ok)throw new Error("Commit hazırlandı ancak branch güncellenemedi ("+update.status+").");
      status.textContent="Push tamamlandı: "+commit.sha;
    }catch(error){status.textContent="GitHub hatası: "+error.message;}
  }
  github.addEventListener("click",e=>{
    if(e.target===github||e.target.closest('[data-git-action="close"]')){github.classList.remove("open");$('[data-git="token"]',github).value="";githubToken="";return;}
    const action=e.target.closest("[data-git-action]")?.dataset.gitAction;
    if(action==="compare"||action==="push")githubAction(action);
  });
  document.querySelectorAll("[data-preview-size]").forEach(button=>button.addEventListener("click",()=>{
    document.querySelectorAll("[data-preview-size]").forEach(x=>x.classList.toggle("active",x===button));
    const frame=document.querySelector("#previewFrame");frame.classList.remove("preview-tablet","preview-mobile");
    if(button.dataset.previewSize!=="desktop")frame.classList.add("preview-"+button.dataset.previewSize);
  }));
  setMinimap(true);
  return {setModel,attachBreakpointHandler,instrumentSource};
}
