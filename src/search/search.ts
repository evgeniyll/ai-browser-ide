import type { SearchResult } from "../types.js";

export function searchFiles(paths: string[], query: string): SearchResult[] {
  const q = query.toLowerCase();
  const out: SearchResult[] = [];
  for (const p of paths) {
    if (p.toLowerCase().includes(q)) {
      out.push({ path: p, line: 1, text: p, score: 1 });
    }
  }
  // Sort by score desc, then path.
  return out.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
}

export function sortResults<T>(items: T[], key: (x: T) => number | string, dir: "asc" | "desc" = "asc"): T[] {
  const sorted = [...items].sort((a, b) => {
    const ka = key(a), kb = key(b);
    if (ka < kb) return -1;
    if (ka > kb) return 1;
    return 0;
  });
  return dir === "desc" ? sorted.reverse() : sorted;
}