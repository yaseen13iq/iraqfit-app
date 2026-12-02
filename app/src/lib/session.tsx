// حالة الدخول: من هو المستخدم الحالي (مشترك أو مدرب)
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { api, clearToken, loadToken, saveToken, setUnauthorizedHandler, setBannedHandler, type Me, type AppConfig } from './api';
import { realtime } from './realtime';
import { registerPush, unregisterPush } from './push';
import { cacheClear, cacheGet, cacheSet } from './cache';

type Ctx = {
  ready: boolean;
  me: Me | null;
  refresh: () => Promise<void>;
  redeem: (code: string) => Promise<void>;
  coachLogin: (password: string) => Promise<void>;
  logout: () => Promise<void>;
  setMe: (m: Me | null) => void;
  // إعدادات من لوحة التحكم: شاشة التحديث والميزات (تشتغل حتى قبل الدخول)
  config: AppConfig | null;
  refreshConfig: () => Promise<void>;
};
const SessionCtx = createContext<Ctx>(null as any);
export const useSession = () => useContext(SessionCtx);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);

  const refresh = useCallback(async () => {
    try { setMe(await api<Me>('/me')); } catch (e: any) {
      if (e.status === 401) setMe(null);
      // المحظور: /me ما يرجع، فنقرأ الحظر من الإعدادات العامة
      if (e.code === 'banned') { try { const c = await api<AppConfig>('/app/config'); setConfig(c); setMe((m) => (m ? { ...m, ban: c.ban } : m)); } catch {} }
    }
  }, []);
  const refreshConfig = useCallback(async () => {
    try { setConfig(await api<AppConfig>('/app/config')); } catch {}
  }, []);

  // كل ما يرجع التطبيق للواجهة نحدّث الإعدادات (التحديث، الميزات، الحظر)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') { refreshConfig(); } });
    return () => sub.remove();
  }, [refreshConfig]);
  useEffect(() => { setBannedHandler(() => { refresh(); refreshConfig(); }); }, [refresh, refreshConfig]);

  const afterLogin = useCallback(async (token: string, user: Me) => {
    cacheClear();
    await saveToken(token);
    setMe(user);
    realtime.start();
    registerPush().catch(() => {});
    refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    const pushToken = await unregisterPush().catch(() => null);
    try { await api('/auth/logout', { method: 'POST', body: { pushToken } }); } catch {}
    realtime.stop();
    await clearToken();
    cacheClear();
    setMe(null);
  }, []);

  // نحفظ الحساب والإعدادات محلياً بكل تحديث، حتى التطبيق يفتح بلحظة على آخر حالة
  useEffect(() => { if (me && me.id) cacheSet('me', me); }, [me]);
  useEffect(() => { if (config) cacheSet('config', config); }, [config]);

  useEffect(() => {
    setUnauthorizedHandler(() => { realtime.stop(); clearToken(); cacheClear(); setMe(null); });
    (async () => {
      const t = await loadToken().catch(() => null);
      const cachedMe = t ? cacheGet<Me>('me') : undefined;
      const cachedCfg = cacheGet<AppConfig>('config');
      if (t && cachedMe && cachedCfg && !cachedMe.ban) {
        // فتح فوري من الذاكرة المحلية، والتحديث من الخادم يصير بالخلفية
        setConfig(cachedCfg);
        setMe(cachedMe);
        setReady(true);
        realtime.start();
        registerPush().catch(() => {});
        api<AppConfig>('/app/config').then(setConfig).catch(() => {});
        try { setMe(await api<Me>('/me')); } catch (e: any) {
          if (e.status === 401) { await clearToken(); cacheClear(); setMe(null); }
          if (e.code === 'banned') { try { const c = await api<AppConfig>('/app/config'); setConfig(c); setMe((m) => (m ? { ...m, ban: c.ban } : m)); } catch {} }
        }
        return;
      }
      const cfg = api<AppConfig>('/app/config').then(setConfig).catch(() => { if (cachedCfg) setConfig(cachedCfg); });
      if (t) {
        try {
          setMe(await api<Me>('/me'));
          realtime.start();
          registerPush().catch(() => {});
        } catch (e: any) {
          if (e.status === 401) await clearToken();
          if (e.code === 'banned') {
            // محظور: نعرض شاشة الحظر بحساب مختصر
            try { const c = await api<AppConfig>('/app/config'); setConfig(c); setMe({ id: '', role: 'member', name: '', createdAt: 0, ban: c.ban }); realtime.start(); } catch {}
          }
        }
      }
      // ما نوقف التطبيق على الإعدادات أكثر من 5 ثواني (النت الضعيف)
      await Promise.race([cfg, new Promise((r) => setTimeout(r, 5000))]);
      setReady(true);
    })();
  }, []);

  const redeem = useCallback(async (code: string) => {
    const r = await api<{ token: string; user: Me }>('/auth/redeem', { method: 'POST', body: { code, device: 'app' } });
    await afterLogin(r.token, r.user);
  }, [afterLogin]);

  const coachLogin = useCallback(async (password: string) => {
    const r = await api<{ token: string; user: Me }>('/auth/coach', { method: 'POST', body: { password, device: 'app' } });
    await afterLogin(r.token, r.user);
  }, [afterLogin]);

  return <SessionCtx.Provider value={{ ready, me, refresh, redeem, coachLogin, logout, setMe, config, refreshConfig }}>{children}</SessionCtx.Provider>;
}
