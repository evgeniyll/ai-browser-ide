const urlInput = document.getElementById("url");
const goBtn = document.getElementById("go");

goBtn.addEventListener("click", async () => {
  await window.aiBrowser.navigate(urlInput.value);
});

document.getElementById("clickTest").addEventListener("click", async () => {
  await window.aiBrowser.click("a");
});