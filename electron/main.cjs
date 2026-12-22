const { app, BrowserWindow, ipcMain, session } = require("electron");
const path = require("path");
const { spawn } = require("child_process");

let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 920,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
    },
  });
  const autotest = process.env.AI_AUTOTEST_TASK || "";
  win.loadFile(path.join(__dirname, "..", "renderer", "index.html"), autotest ? { query: { autotest } } : undefined);
  win.webContents.on("console-message", (_e, _level, message) => {
    console.log("[renderer]", message);
    if (message.includes("AUTOTEST_DONE")) {
      setTimeout(() => app.quit(), 1000);
    }
  });
}

app.whenReady().then(() => {
  createWindow();
  session.defaultSession.on("will-download", (_e, item) => {
    const send = (state) => {
      if (win && !win.isDestroyed()) {
        win.webContents.send("download", {
          name: item.getFilename(),
          state,
          path: item.getSavePath(),
        });
      }
    };
    send("started");
    item.on("updated", () => send(item.isPaused() ? "paused" : "progress"));
    item.on("done", (_e, state) => send(state));
  });
});

app.on("window-all-closed", () => app.quit());

ipcMain.handle("aiTask", async (_e, task, pageText, url, step, pageHtml, history) => {
  const prompt = [
    "You control a web browser with Tampermonkey-like powers.",
    "Return ONLY one JSON object. No markdown.",
    "It MUST include an 'action' field.",
    "Allowed actions:",
    '{"action":"navigate","url":"https://..."}',
    '{"action":"search","query":"..."}',
    '{"action":"click","selector":"css selector"}',
    '{"action":"clickText","text":"visible text"}',
    '{"action":"type","selector":"css selector","text":"..."}',
    '{"action":"scroll","y":500}',
    '{"action":"injectJS","code":"javascript code"}',
    '{"action":"injectCSS","css":"css code"}',
    '{"action":"insertHTML","selector":"body","html":"<div>hi</div>"}',
    '{"action":"saveScript","name":"script name","pattern":"example.com","code":"javascript code"}',
    '{"action":"runScript","name":"script name"}',
    '{"action":"listScripts"}',
    '{"action":"back"}',
    '{"action":"forward"}',
    '{"action":"reload"}',
    '{"action":"wait","ms":500}',
    '{"action":"done","message":"..."}',
    "When the answer is visible on the page, return {\"action\":\"done\",\"message\":\"the answer\"}.",
    "Do not repeat actions that already succeeded. If the task is complete, return done.",
    "Previous actions: " + (history || "none"),
    "Task: " + task,
    "Step: " + step,
    "Current URL: " + (url || ""),
    "Page text (truncated): " + (pageText || "").slice(0, 3000),
    "Page HTML (truncated): " + (pageHtml || "").slice(0, 3000),
  ].join("\n");

  const python = process.platform === "win32" ? "python" : "python3";
  const script = path.join(__dirname, "..", "agent.py");
  const providers = process.env.AI_PROVIDER
    ? [process.env.AI_PROVIDER]
    : ["jarvisclaw", "kilo", "ovh", "blockrun", "grexlabs", "llm7", "pollinations"];

  const runAgent = (provider) => new Promise((resolve) => {
    const child = spawn(python, [script, "--provider", provider, prompt], {
      cwd: path.join(__dirname, ".."),
    });
    let out = "";
    let err = "";
    const timer = setTimeout(() => { try { child.kill(); } catch {} }, 90000);
    child.stdout.on("data", (d) => { out += d.toString(); });
    child.stderr.on("data", (d) => { err += d.toString(); });
    child.on("close", () => {
      clearTimeout(timer);
      resolve({ out, err });
    });
  });

  let lastErr = "";
  for (const provider of providers) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await runAgent(provider);
      const out = (result.out || "").trim();
      if (out && !/^all providers failed/i.test(out)) return out;
      lastErr = result.err || "";
      const limited = /FREE_LIMIT|Retry after|429|Too Many|quota/i.test(lastErr);
      if (limited && attempt === 0) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      break;
    }
  }
  return "AI_FAILED: " + lastErr.slice(-300);
});