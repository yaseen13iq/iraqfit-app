// تجهيز الصور والفيديو قبل الإرسال: أصغر حجماً وأسرع رفعاً، ويشتغل على كل الأجهزة
// الصور: HEIC والصور الكبيرة تتحول JPG بعرض أقصاه 2048
// الفيديو: H.264 بجودة مناسبة للموبايل (فيديو الآيفون HEVC ما يشتغل على كل الأندرويدات)
import { Image, Video } from 'react-native-compressor';
import { File } from 'expo-file-system';

const size = (uri: string) => { try { return new File(uri).size || 0; } catch { return 0; } };

export async function prepareImage(uri: string, mime: string): Promise<{ uri: string; mime: string }> {
  if (mime === 'image/gif') return { uri, mime };
  const heavy = /heic|heif/i.test(mime) || /\.(heic|heif)$/i.test(uri) || size(uri) > 1.5 * 1024 * 1024;
  if (!heavy) return { uri, mime };
  try {
    const out = await Image.compress(uri, { compressionMethod: 'manual', maxWidth: 2048, maxHeight: 2048, quality: 0.82, output: 'jpg' });
    return { uri: out.startsWith('file:') ? out : 'file://' + out, mime: 'image/jpeg' };
  } catch { return { uri, mime }; }
}

export async function prepareVideo(uri: string, mime: string, onProgress?: (p: number) => void): Promise<{ uri: string; mime: string }> {
  try {
    const out = await Video.compress(uri, { compressionMethod: 'auto', minimumFileSizeForCompress: 3, preserveMetadata: false }, (p) => onProgress?.(p));
    if (!out) return { uri, mime };
    return { uri: out.startsWith('file:') ? out : 'file://' + out, mime: 'video/mp4' };
  } catch { return { uri, mime }; }
}
