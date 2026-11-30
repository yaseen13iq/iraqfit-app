// حالة الدخول: من هو المستخدم الحالي (مشترك أو مدرب)
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, clearToken, loadToken, saveToken, setUnauthorizedHandler, type Me } from './api';
import { realtime } from './realtime';
import { registerPush, unregisterPush } from './push';

type Ctx = {
  ready: boolean;
  me: Me | null;
  refresh: () => Promise<void>;
  redeem: (code: string) => Promise<void>;
  coachLogin: (password: string) => Promise<void>;
  logout: () => Promise<void>;
  setMe: (m: Me | null) => void;
};
const SessionCtx = createContext<Ctx>(null as any);
export const useSession = () => useContext(SessionCtx);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Me | null>(null);

  const refresh = useCallback(async () => {
    try { setMe(await api<Me>('/me')); } catch (e: any) { if (e.status === 401) setMe(null); }
  }, []);

  const afterLogin = useCallback(async (token: string, user: Me) => {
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
    setMe(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => { realtime.stop(); clearToken(); setMe(null); });
    (async () => {
      const t = await loadToken();
      if (t) {
        try {
          setMe(await api<Me>('/me'));
          realtime.start();
          registerPush().catch(() => {});
        } catch (e: any) {
          if (e.status === 401) await clearToken();
        }
      }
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

  return <SessionCtx.Provider value={{ ready, me, refresh, redeem, coachLogin, logout, setMe }}>{children}</SessionCtx.Provider>;
}
