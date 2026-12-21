import { spawn } from "node:child_process";
import { CdpClient } from "./dist/browser/cdp.js";

const edgePath = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const userDataDir = "C:/temp/ai-browser-profile";
const port = 9223;
const startUrl = "https://example.com";

const browser = spawn(edgePath, [
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${userDataDir}`,
  startUrl,
], { detached: true, stdio: "ignore" });
browser.unref();
console.log("Launched browser (PID " + browser.pid + ")");

// Wait for DevTools endpoint.
for (let i = 0; i < 50; i++) {
  try {
    const r = await fetch(`http://localhost:${port}/json/version`);
    if (r.ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}

const targets = await fetch(`http://localhost:${port}/json/list`).then((r) => r.json());
const page = targets.find((t) => t.type === "page") || targets[0];
if (!page) throw new Error("no page target");

const cdp = new CdpClient();
await cdp.connect(page.webSocketDebuggerUrl);
console.log("Connected to page:", page.url);

await cdp.navigate("https://example.com");
await new Promise((r) => setTimeout(r, 1500));
console.log("Navigated to example.com");

await cdp.type("body", "");
const shot = await cdp.screenshot();
console.log("Screenshot captured, base64 length:", shot.length);

console.log("Browser is running. Close the window or press Ctrl+C to stop this script.");
// Keep process alive.
setInterval(() => {}, 1000);