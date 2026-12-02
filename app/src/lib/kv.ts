// تخزين محلي متزامن وسريع على الجهاز (SQLite) — أساس «كلشي فوري» (الرقم 20 بالخطة)
import { Storage } from 'expo-sqlite/kv-store';

export const kv = {
  get: (k: string): string | null => { try { return Storage.getItemSync(k); } catch { return null; } },
  set: (k: string, v: string) => { try { Storage.setItemSync(k, v); } catch {} },
  del: (k: string) => { try { Storage.removeItemSync(k); } catch {} },
  keys: (): string[] => { try { return Storage.getAllKeysSync(); } catch { return []; } }
};
