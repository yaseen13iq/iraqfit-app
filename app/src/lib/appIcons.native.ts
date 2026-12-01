// أيقونات التطبيق البديلة (آيفون وأندرويد)
import { setAlternateAppIcon, supportsAlternateIcons } from 'expo-alternate-app-icons';
import { notice } from './confirm';
import { tr } from './i18n';

export function appIcons() {
  return {
    supported: !!supportsAlternateIcons,
    set: async (name: string | null) => {
      try { await setAlternateAppIcon(name); return true; }
      catch (e: any) { notice(tr('ما تغيّرت الأيقونة'), e?.message || ''); return false; }
    }
  };
}
