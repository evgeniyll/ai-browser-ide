export const BLOCKED_NAMES = [".env", ".env.local", "id_rsa", "id_ed25519"];
export const ALLOWED_EXT = [".ts", ".tsx", ".js", ".json", ".md", ".css", ".html", ".txt"];
export const MAX_FILE_BYTES = 256 * 1024;

export function normalizePath(p: string): string {
  // Remove leading slashes and collapse traversal.
  const parts = p.replace(/\\/g, "/").split("/");
  const out: string[] = [];
  for (const part of parts) {
    if (part === "" || part === ".") continue;
    if (part === "..") throw new Error("path traversal blocked");
    out.push(part);
  }
  if (out.length === 0) throw new Error("empty path");
  return out.join("/");
}

export function isBlockedName(name: string): boolean {
  const base = name.split("/").pop() || "";
  return BLOCKED_NAMES.includes(base) || base.startsWith(".");
}

export function hasAllowedExt(path: string): boolean {
  return ALLOWED_EXT.some((ext) => path.toLowerCase().endsWith(ext));
}

export function scanContent(content: string): void {
  const lowered = content.toLowerCase();
  const bad = ["<script", "eval(", "document.cookie", "process.env", "rm -rf", "curl http"];
  for (const b of bad) {
    if (lowered.includes(b)) throw new Error("blocked content: " + b);
  }
  if (content.length > MAX_FILE_BYTES) throw new Error("file too large");
}