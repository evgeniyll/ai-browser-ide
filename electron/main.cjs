const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");

let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
    },
  });
  win.loadFile(path.join(__dirname, "..", "renderer", "index.html"));
  win.webContents.on("did-finish-load", () => {
    try {
      win.webContents.debugger.attach("1.3");
    } catch (e) {
      console.error("debugger attach failed", e);
    }
  });
}

app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());

ipcMain.handle("navigate", async (_e, url) => {
  await win.webContents.debugger.sendCommand("Page.navigate", { url });
  return true;
});

ipcMain.handle("click", async (_e, selector) => {
  await win.webContents.debugger.sendCommand("Runtime.evaluate", {
    expression: `document.querySelector(${JSON.stringify(selector)})?.click()`,
  });
  return true;
});

ipcMain.handle("type", async (_e, selector, text) => {
  await win.webContents.debugger.sendCommand("Runtime.evaluate", {
    expression: `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (el) { el.value = ${JSON.stringify(text)}; el.dispatchEvent(new Event('input', {bubbles:true})); } })()`,
  });
  return true;
});

ipcMain.handle("screenshot", async () => {
  const r = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
  return r.data;
});