// اختيار صورة شخصية ورفعها
import * as ImagePicker from 'expo-image-picker';
import { uploadAvatar } from './api';
import { notice } from './confirm';
import { tr } from './i18n';

export async function pickAvatar(path: string): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) { notice(tr('الصلاحية مطلوبة'), tr('فعّل الوصول للصور من الإعدادات')); return null; }
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6, allowsEditing: true, aspect: [1, 1] });
  if (r.canceled || !r.assets?.length) return null;
  try {
    const out = await uploadAvatar(path, r.assets[0].uri, r.assets[0].mimeType || 'image/jpeg');
    return out.avatarUrl;
  } catch (e: any) { notice(tr('ما انرفعت الصورة'), e.message); return null; }
}
