// الويب: localStorage
const ls = () => (typeof localStorage === 'undefined' ? null : localStorage);
export const kv = {
  get: (k: string): string | null => { try { return ls()?.getItem(k) ?? null; } catch { return null; } },
  set: (k: string, v: string) => { try { ls()?.setItem(k, v); } catch {} },
  del: (k: string) => { try { ls()?.removeItem(k); } catch {} },
  keys: (): string[] => { try { const s = ls(); return s ? Object.keys(s) : []; } catch { return []; } }
};
