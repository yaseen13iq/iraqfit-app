// حالة الطرف الثاني: متصل الآن أو آخر ظهور
import { useEffect, useState } from 'react';
import { api, type Presence } from './api';
import { realtime } from './realtime';
import { fmtRelative } from './theme';
import { tr } from './i18n';

export function usePresence(path: string | null) {
  const [p, setP] = useState<Presence | null>(null);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    const load = () => api<Presence>(path).then((r) => { if (alive) setP(r); }).catch(() => {});
    load();
    const t = setInterval(load, 30000);
    const off = realtime.onStatus((c) => { if (c) load(); });
    return () => { alive = false; clearInterval(t); off(); };
  }, [path]);
  return p;
}

export function presenceText(p: Presence | null, typing?: boolean) {
  if (typing) return tr('يكتب الآن…');
  if (!p) return '';
  if (p.online) return tr('متصل الآن');
  if (p.lastSeen) {
    const r = fmtRelative(p.lastSeen);
    return r === tr('الآن') ? tr('آخر ظهور قبل قليل') : tr('آخر ظهور {0}', r);
  }
  return '';
}
