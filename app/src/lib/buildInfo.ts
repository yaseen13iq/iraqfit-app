// رقم الإصدار وتاريخه (من إعدادات البناء، ومن app.json كاحتياط بالمتصفح)
import Constants from 'expo-constants';
import appJson from '../../app.json';
import { fmtDate } from './theme';

export function appVersion(): string {
  return appJson.expo.version || Constants.expoConfig?.version || '';
}
export function releaseDate(): string {
  const d = process.env.EXPO_PUBLIC_RELEASE_DATE || (Constants.expoConfig?.extra as any)?.releaseDate || (appJson.expo as any).extra?.releaseDate;
  if (!d) return '';
  const t = Date.parse(d + 'T12:00:00Z');
  return isNaN(t) ? d : fmtDate(t, true);
}
