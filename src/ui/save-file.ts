import { toFile } from '../store/storage.ts';
import type { Project } from '../types.ts';

export function fileName(name: string): string {
  const safe = name.replace(/[\\/:*?"<>|]/g, '-').replace(/^[.\s]+|[.\s]+$/g, '');
  return `${safe || 'beat'}.tapbeat.json`;
}

/** Gives the project to the browser as a download. */
export function saveToFile(project: Project): void {
  const url = URL.createObjectURL(new Blob([toFile(project)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName(project.name);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
