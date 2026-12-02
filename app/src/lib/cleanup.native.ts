// تنظيف ملفات التطبيق المؤقتة حتى ما يكبر حجمه:
// 1) نحذف نسخة الصورة/الفيديو/البصمة المؤقتة أول ما يخلص رفعها
// 2) عند فتح التطبيق نحذف الملفات المؤقتة القديمة (اختيار الصور، المصغّرات، التسجيلات، الحفظ والمشاركة)
// 3) إذا الكاش تجاوز 150 ميغا ينمسح تلقائياً (الملفات تنزل من جديد عند الحاجة)
import { Directory, File, Paths } from 'expo-file-system';
import { cacheUsage, clearCache } from './storage';

export const CACHE_LIMIT = 150 * 1024 * 1024;
const TEMP = /\/(ImagePicker|ImageManipulator|VideoThumbnails|Camera|DocumentPicker|Audio|Recordings|recordings|saved|ExpoAudio|AV)\//;

function roots(): string[] {
  const cache = Paths.cache.uri;
  const out = [cache];
  // مجلد tmp بالآيفون (جنب Library/Caches)
  if (/\/Library\/Caches\/?$/.test(cache)) out.push(cache.replace(/\/Library\/Caches\/?$/, '/tmp/'));
  return out;
}

export function releaseLocal(uri?: string | null) {
  if (!uri || !uri.startsWith('file:')) return;
  // ما نحذف إلا ملفاتنا المؤقتة، أبداً ملفات المستخدم الأصلية
  if (!roots().some((r) => uri.startsWith(r))) return;
  try { const f = new File(uri); if (f.exists) f.delete(); } catch {}
}

function walk(dir: Directory, fn: (f: File) => void, depth = 0) {
  if (depth > 8) return;
  let items: (Directory | File)[] = [];
  try { items = dir.list(); } catch { return; }
  for (const it of items) {
    if (it instanceof File) fn(it);
    else walk(it as Directory, fn, depth + 1);
  }
}

let running = false;
export async function autoCleanup(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const cutoff = Date.now() - 60 * 60 * 1000;
    for (const r of roots()) {
      const d = new Directory(r);
      if (!d.exists) continue;
      walk(d, (f) => {
        try {
          const isTmp = r.endsWith('/tmp/') || TEMP.test(f.uri);
          if (!isTmp) return;
          const t = f.modificationTime ?? 0;
          if (!t || t < cutoff) f.delete();
        } catch {}
      });
    }
    const u = await cacheUsage();
    const total = Object.values(u).reduce((a, b) => a + b, 0);
    if (total > CACHE_LIMIT) await clearCache();
  } catch {} finally { running = false; }
}
