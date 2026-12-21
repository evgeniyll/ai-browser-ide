const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const { spawn } = require("child_process");

let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1360,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
    },
  });
  win.loadFile(path.join(__dirname, "..", "renderer", "index.html"));
  win.webContents.on("did-finish-load", () => {
    try { win.webContents.debugger.attach("1.3"); } catch (e) { console.error(e); }
  });
}

app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());

function dbg(method, params = {}) {
  return win.webContents.debugger.sendCommand(method, params);
}

ipcMain.handle("navigate", async (_e, url) => {
  await dbg("Page.navigate", { url });
  return true;
});

ipcMain.handle("back", async () => {
  await dbg("Runtime.evaluate", { expression: "history.back()" });
  return true;
});

ipcMain.handle("forward", async () => {
  await dbg("Runtime.evaluate", { expression: "history.forward()" });
  return true;
});

ipcMain.handle("reload", async () => {
  await dbg("Page.reload", {});
  return true;
});

ipcMain.handle("click", async (_e, selector) => {
  await dbg("Runtime.evaluate", {
    expression: `document.querySelector(${JSON.stringify(selector)})?.click()`,
  });
  return true;
});

ipcMain.handle("type", async (_e, selector, text) => {
  await dbg("Runtime.evaluate", {
    expression: `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (el) { el.value = ${JSON.stringify(text)}; el.dispatchEvent(new Event('input', {bubbles:true})); } })()`,
  });
  return true;
});

ipcMain.handle("screenshot", async () => {
  const r = await dbg("Page.captureScreenshot", { format: "png" });
  return r.data;
});

ipcMain.handle("aiTask", async (_e, task) => {
  const prompt = [
    "You control a web browser.",
    "Return ONLY a JSON array of actions. No markdown.",
    "Allowed actions:",
    '{"action":"navigate","url":"https://..."}',
    '{"action":"search","query":"..."}',
    '{"action":"click","selector":"css selector"}',
    '{"action":"type","selector":"css selector","text":"..."}',
    '{"action":"wait","ms":500}',
    "Task: " + task,
  ].join(" ");

  const python = process.platform === "win32" ? "python" : "python3";
  const script = path.join(__dirname, "..", "agent.py");

  const result = await new Promise((resolve) => {
    const child = spawn(python, [script, "--provider", "grexlabs", prompt], { cwd: path.join(__dirname, "..") });
    let out = "";
    let err = "";
    const timer = setTimeout(() => { try { child.kill(); } catch {} }, 120000);
    child.stdout.on("data", (d) => { out += d.toString(); });
    child.stderr.on("data", (d) => { err += d.toString(); });
    child.on("close", () => {
      clearTimeout(timer);
      resolve({ out, err });
    });
  });

  // Extract JSON array from model output.
  const start = result.out.indexOf("[");
  const end = result.out.lastIndexOf("]");
  let actions = [];
  if (start !== -1 && end !== -1) {
    try { actions = JSON.parse(result.out.slice(start, end + 1)); } catch {}
  }

  const log = [];
  for (const a of actions) {
    try {
      if (a.action === "navigate" && a.url) {
        await dbg("Page.navigate", { url: a.url });
        log.push("navigate: " + a.url);
      } else if (a.action === "search" && a.query) {
        await dbg("Page.navigate", { url: "https://duckduckgo.com/?q=" + encodeURIComponent(a.query) });
        log.push("search: " + a.query);
      } else if (a.action === "click" && a.selector) {
        await dbg("Runtime.evaluate", { expression: `document.querySelector(${JSON.stringify(a.selector)})?.click()` });
        log.push("click: " + a.selector);
      } else if (a.action === "type" && a.selector) {
        await dbg("Runtime.evaluate", { expression: `(() => { const el = document.querySelector(${JSON.stringify(a.selector)}); if (el) { el.value = ${JSON.stringify(a.text || "")}; el.dispatchEvent(new Event('input', {bubbles:true})); } })()` });
        log.push("type: " + a.selector);
      } else if (a.action === "wait") {
        await new Promise((r) => setTimeout(r, a.ms || 500));
        log.push("wait: " + (a.ms || 500));
      }
      await new Promise((r) => setTimeout(r, 400));
    } catch (e) {
      log.push("error: " + String(e));
    }
  }

  if (actions.length === 0) {
    log.push("AI did not return actions.");
    if (result.err) log.push(result.err.slice(0, 500));
    if (result.out) log.push(result.out.slice(0, 1000));
  }
  return log.join("\n");
});