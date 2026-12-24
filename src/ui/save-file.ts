import { toFile } from '../store/storage.ts';
import type { Project } from '../types.ts';

export function fileName(name: string, ending = 'tapbeat.json'): string {
  const safe = name.replace(/[\\/:*?"<>|]/g, '-').replace(/^[.\s]+|[.\s]+$/g, '');
  return `${safe || 'beat'}.${ending}`;
}

/** Gives a file to the browser as a download. */
export function saveFile(data: BlobPart, name: string, type: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const saveToFile = (project: Project): void => saveFile(toFile(project), fileName(project.name), 'application/json');
