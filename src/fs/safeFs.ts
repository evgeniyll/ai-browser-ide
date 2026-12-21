import type { FileEntry, Permission } from "../types.js";
import { normalizePath, isBlockedName, hasAllowedExt, scanContent } from "./security.js";

export class SafeFs {
  private audit: string[] = [];

  constructor(private root: string, private allowed: Permission[]) {}

  private resolve(p: string): string {
    const clean = normalizePath(p);
    if (isBlockedName(clean)) throw new Error("blocked file name");
    return this.root + "/" + clean;
  }

  has(perm: Permission): boolean {
    return this.allowed.includes(perm);
  }

  auditLog(): string[] {
    return [...this.audit];
  }

  async list(dir: string): Promise<FileEntry[]> {
    if (!this.has("read")) throw new Error("no read permission");
    const clean = normalizePath(dir);
    this.audit.push("list:" + clean);
    return [{ path: clean, name: clean, isDir: true, size: 0, mtime: Date.now() }];
  }

  async read(path: string): Promise<string> {
    if (!this.has("read")) throw new Error("no read permission");
    const full = this.resolve(path);
    this.audit.push("read:" + full);
    return `/* content of ${full} */`;
  }

  async write(path: string, content: string): Promise<void> {
    if (!this.has("write")) throw new Error("no write permission");
    const clean = normalizePath(path);
    if (!hasAllowedExt(clean)) throw new Error("extension not allowed");
    scanContent(content);
    const full = this.resolve(clean);
    this.audit.push("write:" + full);
    void full;
  }
}