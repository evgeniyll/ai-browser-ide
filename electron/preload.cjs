const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("aiBrowser", {
  aiTask: (task, pageText, url, step) => ipcRenderer.invoke("aiTask", task, pageText, url, step),
  onDownload: (cb) => ipcRenderer.on("download", (_e, data) => cb(data)),
});