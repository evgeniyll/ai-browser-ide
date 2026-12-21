const urlInput = document.getElementById("url");
const view = document.getElementById("view");

document.getElementById("go").addEventListener("click", async () => {
  await window.aiBrowser.navigate(urlInput.value);
});

document.getElementById("back").addEventListener("click", () => window.aiBrowser.back());
document.getElementById("fwd").addEventListener("click", () => window.aiBrowser.forward());
document.getElementById("reload").addEventListener("click", () => window.aiBrowser.reload());

document.getElementById("runTask").addEventListener("click", async () => {
  const task = document.getElementById("task").value;
  const log = document.getElementById("log");
  log.textContent = "Running AI...\n";
  const res = await window.aiBrowser.aiTask(task);
  log.textContent = res;
});