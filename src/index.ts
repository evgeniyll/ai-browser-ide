import { CdpClient } from "./browser/cdp.js";
import { SafeFs } from "./fs/safeFs.js";
import { searchFiles, sortResults } from "./search/search.js";
import { applyCss, setHtml } from "./ui/ui.js";

export { CdpClient, SafeFs, searchFiles, sortResults, applyCss, setHtml };

// Minimal demo wiring.
export async function demo(): Promise<void> {
  const fs = new SafeFs("/workspace", ["read", "write"]);
  await fs.write("hello.ts", "console.log('hi')");
  const files = await fs.list(".");
  console.log("files", files);
  const hits = searchFiles(["a.ts", "b.md"], "a");
  console.log("hits", sortResults(hits, (x) => x.score, "desc"));
  applyCss("body { font-family: system-ui; }");
  setHtml("#app", "<h1>AI Browser IDE</h1>");
  const cdp = new CdpClient();
  void cdp;
}