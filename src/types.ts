export type Permission = "read" | "write" | "execute";

export interface FileEntry {
  path: string;
  name: string;
  isDir: boolean;
  size: number;
  mtime: number;
}

export interface SearchResult {
  path: string;
  line: number;
  text: string;
  score: number;
}