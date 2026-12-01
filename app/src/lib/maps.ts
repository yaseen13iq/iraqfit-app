// فتح الموقع بتطبيق خرائط يختاره المستخدم (Google Maps، Waze، خرائط آبل)
import { Linking, Platform } from 'react-native';
import { tr } from './i18n';

export type MapApp = { key: string; label: string; url: string };

export async function mapApps(lat: number, lng: number, label?: string): Promise<MapApp[]> {
  const q = encodeURIComponent(label || tr('الموقع'));
  const apps: MapApp[] = [];
  if (Platform.OS === 'ios') {
    apps.push({ key: 'apple', label: tr('خرائط آبل'), url: `http://maps.apple.com/?ll=${lat},${lng}&q=${q}` });
    const g = `comgooglemaps://?q=${lat},${lng}&center=${lat},${lng}`;
    if (await Linking.canOpenURL(g).catch(() => false)) apps.push({ key: 'google', label: 'Google Maps', url: g });
    const w = `waze://?ll=${lat},${lng}&navigate=yes`;
    if (await Linking.canOpenURL(w).catch(() => false)) apps.push({ key: 'waze', label: 'Waze', url: w });
    if (apps.length === 1) apps.push({ key: 'gweb', label: tr('Google Maps (المتصفح)'), url: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` });
  } else if (Platform.OS === 'android') {
    // أندرويد يعرض قائمة كل تطبيقات الخرائط المثبتة
    apps.push({ key: 'chooser', label: tr('اختيار تطبيق الخرائط'), url: `geo:${lat},${lng}?q=${lat},${lng}(${q})` });
  } else {
    apps.push({ key: 'gweb', label: 'Google Maps', url: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` });
    apps.push({ key: 'waze', label: 'Waze', url: `https://waze.com/ul?ll=${lat},${lng}&navigate=yes` });
  }
  return apps;
}
