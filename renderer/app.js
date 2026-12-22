const tabs = [];
let activeTabId = null;
let tabCounter = 0;
let stopRequested = false;
let userScripts = [];

const tabsEl = document.getElementById("tabs");
const viewsEl = document.getElementById("views");
const urlInput = document.getElementById("url");
const statusEl = document.getElementById("status");
const logEl = document.getElementById("log");

const searchEngine = (q) => "https://duckduckgo.com/?q=" + encodeURIComponent(q);

function isUrl(text) {
  return /^https?:\/\//i.test(text) || /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(text);
}

function normalizeUrl(text) {
  if (/^https?:\/\//i.test(text)) return text;
  if (isUrl(text)) return "https://" + text;
  return searchEngine(text);
}

function activeWebview() {
  const t = tabs.find((x) => x.id === activeTabId);
  return t ? t.webview : null;
}

function createTab(url = "https://duckduckgo.com") {
  tabCounter += 1;
  const id = tabCounter;
  const wv = document.createElement("webview");
  wv.src = url;
  wv.className = "webview";
  viewsEl.appendChild(wv);

  const tab = { id, webview: wv, title: "New tab", url, injected: new Set() };
  tabs.push(tab);

  const tabEl = document.createElement("div");
  tabEl.className = "tab";
  tabEl.textContent = tab.title;
  tabEl.dataset.id = id;
  const close = document.createElement("span");
  close.className = "close";
  close.textContent = "×";
  close.addEventListener("click", (e) => { e.stopPropagation(); closeTab(id); });
  tabEl.appendChild(close);
  tabEl.addEventListener("click", () => switchTab(id));
  tabsEl.appendChild(tabEl);
  tab.tabEl = tabEl;

  wv.addEventListener("page-title-updated", (e) => {
    tab.title = e.title || url;
    tabEl.textContent = tab.title;
    tabEl.appendChild(close);
  });
  wv.addEventListener("did-navigate", (e) => {
    tab.url = e.url;
    if (id === activeTabId) urlInput.value = e.url;
    addHistory(e.url);
  });
  wv.addEventListener("did-navigate-in-page", (e) => {
    if (id === activeTabId) urlInput.value = e.url;
  });
  wv.addEventListener("did-start-loading", () => { if (id === activeTabId) statusEl.textContent = "Loading..."; });
  wv.addEventListener("did-stop-loading", () => { if (id === activeTabId) statusEl.textContent = "Ready"; });
  wv.addEventListener("did-finish-load", () => applyUserScripts(tab));

  switchTab(id);
  return id;
}

function switchTab(id) {
  activeTabId = id;
  tabs.forEach((t) => {
    t.webview.classList.toggle("active", t.id === id);
    t.tabEl.classList.toggle("active", t.id === id);
  });
  const wv = activeWebview();
  const tab = tabs.find((t) => t.id === id);
  if (wv && tab) urlInput.value = tab.url || (typeof wv.getURL === "function" ? wv.getURL() : "");
}

function closeTab(id) {
  const idx = tabs.findIndex((t) => t.id === id);
  if (idx === -1) return;
  const t = tabs[idx];
  t.webview.remove();
  t.tabEl.remove();
  tabs.splice(idx, 1);
  if (activeTabId === id) {
    const next = tabs[Math.max(0, idx - 1)];
    if (next) switchTab(next.id);
    else createTab();
  }
}

function nav(action) {
  const wv = activeWebview();
  if (!wv) return;
  if (action === "back") wv.goBack();
  else if (action === "forward") wv.goForward();
  else if (action === "reload") wv.reload();
  else if (action === "home") wv.loadURL("https://duckduckgo.com");
}

function go() {
  const wv = activeWebview();
  if (!wv) return;
  wv.loadURL(normalizeUrl(urlInput.value.trim()));
}

function addHistory(url) {
  if (!url || url.startsWith("file:")) return;
  const list = document.getElementById("history");
  const div = document.createElement("div");
  div.textContent = url;
  div.addEventListener("click", () => { createTab(url); });
  list.prepend(div);
  while (list.children.length > 40) list.removeChild(list.lastChild);
}

function addBookmark() {
  const wv = activeWebview();
  if (!wv) return;
  const tab = tabs.find((t) => t.id === activeTabId);
  const url = (tab && tab.url) || (typeof wv.getURL === "function" ? wv.getURL() : "");
  const title = (typeof wv.getTitle === "function" && wv.getTitle()) || url;
  const list = document.getElementById("bookmarks");
  const div = document.createElement("div");
  div.textContent = title;
  div.title = url;
  div.addEventListener("click", () => createTab(url));
  list.appendChild(div);
  localStorage.setItem("bookmarks", list.innerHTML);
}

function loadBookmarks() {
  const saved = localStorage.getItem("bookmarks");
  if (saved) document.getElementById("bookmarks").innerHTML = saved;
  // rebind clicks
  document.querySelectorAll("#bookmarks div").forEach((div) => {
    const url = div.title;
    div.addEventListener("click", () => createTab(url));
  });
}

function loadScripts() {
  try { userScripts = JSON.parse(localStorage.getItem("aiUserScripts") || "[]"); }
  catch { userScripts = []; }
  renderScripts();
}

function saveScripts() {
  localStorage.setItem("aiUserScripts", JSON.stringify(userScripts));
  renderScripts();
}

function patternMatches(pattern, url) {
  if (!pattern || pattern === "*") return true;
  if (pattern.startsWith("/") && pattern.endsWith("/")) {
    try { return new RegExp(pattern.slice(1, -1)).test(url); } catch { return false; }
  }
  return url.includes(pattern);
}

function renderScripts() {
  const list = document.getElementById("scripts");
  if (!list) return;
  list.innerHTML = "";
  userScripts.forEach((s) => {
    const div = document.createElement("div");
    div.textContent = (s.enabled ? "☑ " : "☐ ") + s.name + " [" + s.pattern + "]";
    div.title = "Click to enable/disable";
    div.addEventListener("click", () => { s.enabled = !s.enabled; saveScripts(); });
    const run = document.createElement("span");
    run.textContent = " ▶";
    run.title = "Run now";
    run.addEventListener("click", (e) => { e.stopPropagation(); runUserScript(s); });
    const del = document.createElement("span");
    del.textContent = " ×";
    del.title = "Delete";
    del.addEventListener("click", (e) => {
      e.stopPropagation();
      userScripts = userScripts.filter((x) => x.id !== s.id);
      saveScripts();
    });
    div.appendChild(run);
    div.appendChild(del);
    list.appendChild(div);
  });
}

function runUserScript(script) {
  const wv = activeWebview();
  if (!wv || !script) return;
  wv.executeJavaScript(script.code).catch((e) => console.log("script error", e));
}

function applyUserScripts(tab) {
  if (!tab || !tab.webview) return;
  const url = tab.url || "";
  userScripts.filter((s) => s.enabled && patternMatches(s.pattern, url)).forEach((s) => {
    if (tab.injected.has(s.id)) return;
    tab.injected.add(s.id);
    runUserScript(s);
  });
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function extractJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) return null;
  return text.slice(start, end + 1);
}

function normalizeAction(a) {
  if (!a || typeof a !== "object") return { action: "done", message: "no action" };
  if (a.action) {
    const aliases = {
      open: "navigate", goto: "navigate", visit: "navigate", go: "navigate",
      finish: "done", answer: "done", complete: "done",
      click_text: "clickText", clicktext: "clickText",
      injectjs: "injectJS", addjs: "injectJS", injectcss: "injectCSS", addcss: "injectCSS",
      inserthtml: "insertHTML", injecthtml: "insertHTML", addhtml: "insertHTML",
      savescript: "saveScript", runscript: "runScript", listscripts: "listScripts",
    };
    const key = String(a.action).toLowerCase();
    if (aliases[key]) return { ...a, action: aliases[key] };
    if (/^(open|navigate|visit|go)\s+/i.test(a.action)) {
      return { ...a, action: "navigate", url: a.url || a.action.replace(/^\S+\s+/, "") };
    }
    if (/^(search)\s+/i.test(a.action)) {
      return { ...a, action: "search", query: a.query || a.action.replace(/^\S+\s+/, "") };
    }
    return a;
  }
  if (a.url) return { action: "navigate", url: a.url };
  if (a.query) return { action: "search", query: a.query };
  if (a.selector) return { action: "click", selector: a.selector };
  if (a.message) return { action: "done", message: String(a.message) };
  if (a.text) return { action: "clickText", text: a.text };
  return { action: "__invalid__", message: JSON.stringify(a) };
}

async function executeAction(action) {
  const wv = activeWebview();
  if (!wv) return;
  switch (action.action) {
    case "navigate":
      if (action.url) {
        const u = /^https?:\/\//i.test(action.url) ? action.url : "https://" + action.url;
        wv.loadURL(u);
      }
      break;
    case "search":
      if (action.query) wv.loadURL(searchEngine(action.query));
      break;
    case "click":
      if (action.selector) await wv.executeJavaScript(`document.querySelector(${JSON.stringify(action.selector)})?.click()`);
      break;
    case "clickText":
      if (action.text) await wv.executeJavaScript(`Array.from(document.querySelectorAll('a,button')).find(el => (el.innerText||'').includes(${JSON.stringify(action.text)}))?.click()`);
      break;
    case "type":
      if (action.selector) await wv.executeJavaScript(`(() => { const el = document.querySelector(${JSON.stringify(action.selector)}); if (el) { el.value = ${JSON.stringify(action.text || "")}; el.dispatchEvent(new Event('input', {bubbles:true})); } })()`);
      break;
    case "scroll":
      await wv.executeJavaScript(`window.scrollBy(0, ${Number(action.y) || 500})`);
      break;
    case "back":
      wv.goBack();
      break;
    case "forward":
      wv.goForward();
      break;
    case "reload":
      wv.reload();
      break;
    case "wait":
      await sleep(action.ms || 500);
      break;
    case "injectJS":
      if (action.code) await wv.executeJavaScript(action.code);
      break;
    case "injectCSS":
      if (action.css) await wv.executeJavaScript(`(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(action.css)}; document.head.appendChild(s); })()`);
      break;
    case "insertHTML":
      if (action.selector && action.html) await wv.executeJavaScript(`document.querySelector(${JSON.stringify(action.selector)})?.insertAdjacentHTML('beforeend', ${JSON.stringify(action.html)})`);
      break;
    case "saveScript":
      if (action.code) {
        const existing = userScripts.find((s) => s.name === action.name);
        const script = {
          id: existing ? existing.id : Date.now().toString(36),
          name: action.name || "AI script",
          pattern: action.pattern || "*",
          code: action.code,
          enabled: true,
        };
        if (existing) Object.assign(existing, script);
        else userScripts.push(script);
        saveScripts();
        runUserScript(script);
      }
      break;
    case "runScript":
      runUserScript(userScripts.find((s) => s.name === action.name));
      break;
    case "listScripts":
      logEl.textContent += "\nScripts: " + userScripts.map((s) => s.name).join(", ");
      break;
    case "screenshot":
      try {
        const img = await wv.capturePage();
        const data = img.toDataURL();
        logEl.textContent += "\n[screenshot captured]";
      } catch (e) {
        logEl.textContent += "\n[screenshot failed: " + e + "]";
      }
      break;
    case "done":
      break;
    default:
      logEl.textContent += "\n[unknown action: " + JSON.stringify(action) + "]";
  }
}

async function runAiTask(taskOverride) {
  stopRequested = false;
  const task = (taskOverride || document.getElementById("task").value).trim();
  if (!task) return;
  const log = logEl;
  const history = [];
  log.textContent = "Task: " + task + "\n";
  for (let step = 0; step < 15 && !stopRequested; step++) {
    const wv = activeWebview();
    if (!wv) break;
    const tab = tabs.find((t) => t.id === activeTabId);
    const url = (tab && tab.url) || (typeof wv.getURL === "function" ? wv.getURL() : "");
    const pageText = await wv.executeJavaScript("document.body ? document.body.innerText.slice(0,3500) : ''").catch(() => "");
    const pageHtml = await wv.executeJavaScript("document.documentElement ? document.documentElement.outerHTML.slice(0,4000) : ''").catch(() => "");
    log.textContent += `\nStep ${step + 1}: asking AI...`;
    const raw = await window.aiBrowser.aiTask(task, pageText, url, step, pageHtml, history.slice(-8).join(" | "));
    if (raw.startsWith("AI_FAILED")) {
      log.textContent += "\n" + raw;
      break;
    }
    const json = extractJson(raw);
    let action;
    try { action = normalizeAction(JSON.parse(json)); } catch (e) {
      log.textContent += "\nBad AI output:\n" + raw.slice(0, 500);
      continue;
    }
    log.textContent += "\n" + JSON.stringify(action);
    if (action.action === "__invalid__") {
      log.textContent += "\nInvalid AI action, retrying...";
      history.push("INVALID: " + (action.message || ""));
      continue;
    }
    history.push(JSON.stringify(action));
    if (action.action === "done") {
      log.textContent += "\nDone: " + (action.message || "");
      break;
    }
    await executeAction(action);
    const needsLoad = ["click", "clickText", "navigate", "search", "back", "forward", "reload"].includes(action.action);
    await sleep(needsLoad ? 2200 : 900);
  }
  if (stopRequested) log.textContent += "\nStopped.";
}

// Event wiring
document.getElementById("newTab").addEventListener("click", () => createTab());
document.getElementById("go").addEventListener("click", go);
document.getElementById("url").addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
document.getElementById("back").addEventListener("click", () => nav("back"));
document.getElementById("fwd").addEventListener("click", () => nav("forward"));
document.getElementById("reload").addEventListener("click", () => nav("reload"));
document.getElementById("home").addEventListener("click", () => nav("home"));
document.getElementById("bookmark").addEventListener("click", addBookmark);
document.getElementById("runTask").addEventListener("click", runAiTask);
document.getElementById("analyzeTask").addEventListener("click", () => {
  document.getElementById("task").value = "Analyze the current page HTML and JS. Add a useful HTML/JS change and save it as a userscript with a pattern for this site.";
  runAiTask();
});
document.getElementById("stopTask").addEventListener("click", () => { stopRequested = true; });
document.getElementById("findBtn").addEventListener("click", () => {
  const q = prompt("Find in page:");
  if (q) activeWebview()?.findInPage(q);
});
document.getElementById("devtools").addEventListener("click", () => activeWebview()?.openDevTools());
document.getElementById("fullscreen").addEventListener("click", () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen();
  else document.exitFullscreen();
});

window.aiBrowser.onDownload((data) => {
  const list = document.getElementById("downloads");
  const div = document.createElement("div");
  div.textContent = data.name + " - " + data.state;
  list.prepend(div);
});

// init
loadBookmarks();
loadScripts();
createTab("https://duckduckgo.com");

const autotestTask = new URLSearchParams(location.search).get("autotest");
if (autotestTask) {
  setTimeout(async () => {
    await runAiTask(autotestTask);
    console.log("AUTOTEST_LOG:" + logEl.textContent);
    console.log("AUTOTEST_SCRIPTS:" + JSON.stringify(userScripts.map((s) => ({ name: s.name, pattern: s.pattern, enabled: s.enabled }))));
    console.log("AUTOTEST_DONE");
  }, 5000);
}