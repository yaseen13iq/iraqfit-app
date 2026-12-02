// ذاكرة محلية للصفحات: الشاشة تبين آخر نسخة محفوظة فوراً (حتى بدون إنترنت)، وبنفس اللحظة تجيب الجديد من الخادم وتحدّث نفسها.
// مثل تيليجرام: التطبيق يفتح بأقل من ثانية على آخر شي كنت تشوفه (الرقم 20 بالخطة)
import { useCallback, useEffect, useRef, useState } from 'react';
import { kv } from './kv';
import { api } from './api';

const P = 'c1:';
const mem = new Map<string, unknown>();
const subs = new Map<string, Set<(v: unknown) => void>>();
let writes: Map<string, string> | null = null;

export function cacheGet<T>(key: string): T | undefined {
  if (mem.has(key)) return mem.get(key) as T;
  const raw = kv.get(P + key);
  if (raw == null) return undefined;
  try { const v = JSON.parse(raw) as T; mem.set(key, v); return v; } catch { return undefined; }
}

// الكتابة للقرص تتجمّع وتصير بعد لحظة، حتى ما تثقّل الواجهة
export function cacheSet<T>(key: string, v: T) {
  mem.set(key, v);
  subs.get(key)?.forEach((f) => f(v));
  if (!writes) {
    writes = new Map();
    setTimeout(() => { const w = writes!; writes = null; w.forEach((s, k) => kv.set(P + k, s)); }, 250);
  }
  try { writes.set(key, JSON.stringify(v)); } catch {}
}

export function cacheUpdate<T>(key: string, fn: (v: T | undefined) => T) { cacheSet(key, fn(cacheGet<T>(key))); }

// عند تسجيل الخروج أو تبديل الحساب
export function cacheClear() {
  mem.clear();
  writes = null;
  kv.keys().forEach((k) => { if (k.startsWith(P)) kv.del(k); });
}

export function cacheSubscribe(key: string, f: (v: unknown) => void) {
  let s = subs.get(key);
  if (!s) subs.set(key, (s = new Set()));
  s.add(f);
  return () => { s!.delete(f); };
}

// الاستخدام: const { data, loading, error, reload } = useCached<T>('/coach/inbox')
// data تكون جاهزة من أول رسم إذا انفتحت الصفحة قبل، و loading يعني «ما عندنا شي بعد»
export function useCached<T>(path: string | null, opts: { key?: string; map?: (r: any) => T } = {}) {
  const key = opts.key || path || '';
  const [data, setData] = useState<T | undefined>(() => (key ? cacheGet<T>(key) : undefined));
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false);
  const mapRef = useRef(opts.map);
  useEffect(() => { mapRef.current = opts.map; });
  const [prevKey, setPrevKey] = useState(key);
  if (prevKey !== key) { setPrevKey(key); setData(key ? cacheGet<T>(key) : undefined); setFresh(false); }

  const reload = useCallback(async () => {
    if (!path) return;
    try {
      const r = await api<any>(path);
      const v = (mapRef.current ? mapRef.current(r) : r) as T;
      cacheSet(key, v);
      setData(v);
      setError(null);
    } catch (e: any) { setError(e?.message || 'error'); } finally { setFresh(true); }
  }, [path, key]);

  useEffect(() => { reload(); }, [reload]);
  useEffect(() => (key ? cacheSubscribe(key, (v) => setData(v as T)) : undefined), [key]);

  return { data, loading: data === undefined && !fresh, error, reload, fresh, setData: (v: T) => { cacheSet(key, v); setData(v); } };
}
