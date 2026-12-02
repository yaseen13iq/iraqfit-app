// صورة خلفية المحادثة محفوظة بمجلد التطبيق. مسار المجلد يتغير بالآيفون عند كل تحديث،
// فنحفظ اسم الملف بس ونبني المسار وقت العرض
import { Paths } from 'expo-file-system';
export function wallPath(p?: string) {
  if (!p) return p;
  const m = p.match(/(?:^doc:|\/Documents\/)(wallpapers\/[^/]+)$/) || p.match(/\/files\/(wallpapers\/[^/]+)$/);
  if (m) return Paths.document.uri.replace(/\/?$/, '/') + m[1];
  return p;
}
