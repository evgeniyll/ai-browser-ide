const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("aiBrowser", {
  aiTask: (task, pageText, url, step, pageHtml, history) => ipcRenderer.invoke("aiTask", task, pageText, url, step, pageHtml, history),
  onDownload: (cb) => ipcRenderer.on("download", (_e, data) => cb(data)),
});