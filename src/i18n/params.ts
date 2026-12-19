import type { Issue } from '../domain/types';

/** Typed access to issue parameters (they are plain data produced by the engine). */
export const param = {
  str(issue: Issue, key: string): string {
    const value = issue.params[key];
    return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
  },
  num(issue: Issue, key: string): number {
    const value = issue.params[key];
    return typeof value === 'number' ? value : 0;
  },
  bool(issue: Issue, key: string): boolean {
    return issue.params[key] === true;
  },
  list(issue: Issue, key: string): string[] {
    const value = issue.params[key];
    return Array.isArray(value) ? value.map(String) : [];
  },
  numbers(issue: Issue, key: string): number[] {
    const value = issue.params[key];
    return Array.isArray(value) ? value.filter((v): v is number => typeof v === 'number') : [];
  },
};
