const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("aiBrowser", {
  navigate: (url) => ipcRenderer.invoke("navigate", url),
  back: () => ipcRenderer.invoke("back"),
  forward: () => ipcRenderer.invoke("forward"),
  reload: () => ipcRenderer.invoke("reload"),
  click: (selector) => ipcRenderer.invoke("click", selector),
  type: (selector, text) => ipcRenderer.invoke("type", selector, text),
  screenshot: () => ipcRenderer.invoke("screenshot"),
  aiTask: (task) => ipcRenderer.invoke("aiTask", task),
});