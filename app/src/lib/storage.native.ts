// حجم ملفات التطبيق المؤقتة (الكاش) حسب النوع، ومسحها
import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';

export type Cat = 'images' | 'videos' | 'voice' | 'files' | 'other';
export type Usage = Record<Cat, number>;
const EXT: [Cat, RegExp][] = [
  ['images', /\.(jpe?g|png|webp|heic|gif)$/i],
  ['videos', /\.(mp4|mov|m4v)$/i],
  ['voice', /\.(m4a|mp3|aac|caf|webm|ogg|wav)$/i],
  ['files', /\.(pdf|docx?|xlsx?|zip)$/i]
];
// كاش الصور (SDWebImage بالآيفون، Glide بالأندرويد) ملفاته بدون امتداد
const IMAGE_DIRS = /(SDImageCache|image_manager_disk_cache|expo-image)/i;

function catOf(path: string): Cat {
  if (IMAGE_DIRS.test(path)) return 'images';
  for (const [c, re] of EXT) if (re.test(path)) return c;
  return 'other';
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

// كاش التطبيق ومجلد tmp بالآيفون
function roots(): Directory[] {
  const out = [Paths.cache];
  const c = Paths.cache.uri;
  if (/\/Library\/Caches\/?$/.test(c)) { const t = new Directory(c.replace(/\/Library\/Caches\/?$/, '/tmp/')); if (t.exists) out.push(t); }
  return out;
}

export async function cacheUsage(): Promise<Usage> {
  const u: Usage = { images: 0, videos: 0, voice: 0, files: 0, other: 0 };
  for (const r of roots()) walk(r, (f) => { try { u[catOf(f.uri)] += f.size || 0; } catch {} });
  return u;
}

export async function clearCache(cats?: Cat[]): Promise<void> {
  const all = !cats || cats.length === 5;
  if (all || cats!.includes('images')) { try { await Image.clearDiskCache(); Image.clearMemoryCache(); } catch {} }
  for (const r of roots()) walk(r, (f) => {
    if (all || cats!.includes(catOf(f.uri))) { try { f.delete(); } catch {} }
  });
}
export const storageSupported = true;
