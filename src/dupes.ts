import type { TarEntry } from './tar.ts';

export interface DuplicateGroup {
  path: string;
  count: number;
  totalSize: number;
  entries: TarEntry[];
}

export function findDuplicates(entries: TarEntry[]): DuplicateGroup[] {
  const byPath = new Map<string, TarEntry[]>();
  for (const entry of entries) {
    const list = byPath.get(entry.path);
    if (list === undefined) {
      byPath.set(entry.path, [entry]);
    } else {
      list.push(entry);
    }
  }

  const groups: DuplicateGroup[] = [];
  for (const [path, list] of byPath) {
    if (list.length < 2) continue;
    groups.push({
      path,
      count: list.length,
      totalSize: list.reduce((sum, entry) => sum + entry.size, 0),
      entries: list,
    });
  }

  groups.sort((left, right) => left.path.localeCompare(right.path));
  return groups;
}

export function duplicateSummary(groups: DuplicateGroup[]): string {
  if (groups.length === 0) return 'no duplicate paths';
  const entries = groups.reduce((sum, group) => sum + group.count, 0);
  return `${groups.length} duplicate path(s), ${entries} entries`;
}
