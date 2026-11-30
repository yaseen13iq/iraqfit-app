// اتصال لحظي واحد مع الخادم، يرجع يتصل لحاله إذا انقطع النت
import { AppState } from 'react-native';
import { API_URL, getToken } from './api';

type Listener = (event: any) => void;
const listeners = new Set<Listener>();
let ws: WebSocket | null = null;
let retry = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let ping: ReturnType<typeof setInterval> | null = null;
let wanted = false;
let connected = false;
const statusListeners = new Set<(c: boolean) => void>();

function setConnected(v: boolean) {
  connected = v;
  statusListeners.forEach((fn) => fn(v));
}

function open() {
  const token = getToken();
  if (!wanted || !token) return;
  try { ws?.close(); } catch {}
  const url = API_URL.replace(/^http/, 'ws') + '/ws?token=' + encodeURIComponent(token);
  const sock = new WebSocket(url);
  ws = sock;
  sock.onopen = () => {
    retry = 0;
    setConnected(true);
    if (ping) clearInterval(ping);
    ping = setInterval(() => { try { sock.send(JSON.stringify({ type: 'ping' })); } catch {} }, 25000);
  };
  sock.onmessage = (e) => {
    let ev: any;
    try { ev = JSON.parse(String(e.data)); } catch { return; }
    listeners.forEach((fn) => { try { fn(ev); } catch {} });
  };
  sock.onclose = () => {
    if (ws !== sock) return;
    setConnected(false);
    if (ping) { clearInterval(ping); ping = null; }
    if (!wanted) return;
    const delay = Math.min(30000, 1000 * 2 ** retry++);
    timer = setTimeout(open, delay);
  };
  sock.onerror = () => { try { sock.close(); } catch {} };
}

export const realtime = {
  start() {
    wanted = true;
    if (timer) clearTimeout(timer);
    open();
  },
  stop() {
    wanted = false;
    if (timer) clearTimeout(timer);
    if (ping) clearInterval(ping);
    const s = ws; ws = null;
    try { s?.close(); } catch {}
    setConnected(false);
  },
  send(ev: any) { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(ev)); } catch {} },
  on(fn: Listener) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  onStatus(fn: (c: boolean) => void) { statusListeners.add(fn); return () => { statusListeners.delete(fn); }; },
  get connected() { return connected; }
};

// لما يرجع المستخدم للتطبيق من الخلفية نعيد الاتصال فوراً
AppState.addEventListener('change', (s) => {
  if (s === 'active' && wanted && (!ws || ws.readyState > 1)) { retry = 0; open(); }
});
