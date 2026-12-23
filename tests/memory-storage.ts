/** localStorage for tests. Set `full` to make saving fail, as a browser without room does. */
export class MemoryStorage implements Storage {
  full = false;
  private items = new Map<string, string>();
  get length() { return this.items.size; }
  key(i: number) { return [...this.items.keys()][i] ?? null; }
  getItem(k: string) { return this.items.get(k) ?? null; }
  setItem(k: string, v: string) {
    if (this.full) throw new Error('QuotaExceededError');
    this.items.set(k, v);
  }
  removeItem(k: string) { this.items.delete(k); }
  clear() { this.items.clear(); }
}
