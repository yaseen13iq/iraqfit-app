// حفظ الصور والفيديو بالجهاز، ومشاركة الملفات، وصور مصغّرة للفيديوهات
import { Platform } from 'react-native';
import { router } from 'expo-router';
import { File, Directory, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import * as VideoThumbnails from 'expo-video-thumbnails';

function extFor(type?: string, url?: string) {
  const fromUrl = url && url.split('?')[0].match(/\.(\w{2,4})$/);
  if (fromUrl) return fromUrl[1];
  if (!type) return 'bin';
  if (type.includes('jpeg')) return 'jpg';
  if (type.includes('png')) return 'png';
  if (type.includes('heic')) return 'heic';
  if (type.includes('quicktime')) return 'mov';
  if (type.includes('mp4')) return 'mp4';
  if (type.includes('pdf')) return 'pdf';
  return 'bin';
}

async function download(url: string, type?: string, name?: string) {
  const dir = new Directory(Paths.cache, 'saved');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const fname = (name && /\.\w{2,4}$/.test(name) ? name : `iraqfit-${Date.now()}.${extFor(type, url)}`).replace(/[^\w.\-؀-ۿ]/g, '_');
  const target = new File(dir, fname);
  if (target.exists) target.delete();
  return File.downloadFileAsync(url, target, { idempotent: true });
}

// يحفظ صورة أو فيديو بألبوم الصور
export async function saveToDevice(url: string, type?: string): Promise<'saved' | 'denied' | 'web'> {
  if (Platform.OS === 'web') {
    window.open(url, '_blank');
    return 'web';
  }
  const perm = await MediaLibrary.requestPermissionsAsync(true);
  if (!perm.granted) return 'denied';
  const f = await download(url, type);
  await MediaLibrary.saveToLibraryAsync(f.uri);
  try { f.delete(); } catch {}
  return 'saved';
}

// مشاركة ملف (PDF وغيره) عبر قائمة المشاركة بالجهاز
export async function shareFile(url: string, type?: string, name?: string) {
  if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) { if (Platform.OS === 'web') window.open(url, '_blank'); return; }
  const f = await download(url, type, name);
  await Sharing.shareAsync(f.uri, { mimeType: type });
}

// صورة مصغّرة لأول لقطة من الفيديو (نحفظها بالذاكرة حتى ما تتكرر)
const thumbs = new Map<string, Promise<string | null>>();
export function videoThumb(url?: string, key?: string): Promise<string | null> {
  if (!url || Platform.OS === 'web') return Promise.resolve(null);
  const k = key || url.split('?')[0];
  let p = thumbs.get(k);
  if (!p) {
    p = VideoThumbnails.getThumbnailAsync(url, { time: 300, quality: 0.6 }).then((r) => r.uri).catch(() => null);
    thumbs.set(k, p);
  }
  return p;
}

// صورة غلاف من فيديو محلي (قبل الرفع)
export async function localThumb(uri: string): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try { return (await VideoThumbnails.getThumbnailAsync(uri, { time: 500, quality: 0.7 })).uri; } catch { return null; }
}

// فتح ملف بعارض التطبيق (الاسم والحجم وزر مشاركة)
export function openFile(m: { mediaUrl?: string | null; body?: string; media?: any; createdAt?: number }) {
  if (!m.mediaUrl) return;
  router.push({ pathname: '/file', params: { url: m.mediaUrl, name: m.body || m.media?.name || '', size: m.media?.size ? String(m.media.size) : '', type: m.media?.type || '', at: m.createdAt ? String(m.createdAt) : '' } });
}
