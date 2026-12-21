const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("aiBrowser", {
  navigate: (url) => ipcRenderer.invoke("navigate", url),
  click: (selector) => ipcRenderer.invoke("click", selector),
  type: (selector, text) => ipcRenderer.invoke("type", selector, text),
  screenshot: () => ipcRenderer.invoke("screenshot"),
});