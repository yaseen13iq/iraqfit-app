// إعدادات الخصوصية (ملف بدون اعتماديات حتى ينفحص بسهولة)
const PRIVACY_DEFAULT = { lastSeen: true, online: true, readReceipts: true, photo: 'everyone' };
export const PHOTO_VIS = ['everyone', 'friends', 'coach'];
export function readPrivacy(v) {
  try { return { ...PRIVACY_DEFAULT, ...JSON.parse(v || '{}') }; } catch { return { ...PRIVACY_DEFAULT }; }
}
// منو يشوف صورة البروفايل: المدرب دايماً، والباقي حسب اختيار صاحب الصورة (للمنتدى والقصص لاحقاً)
export function photoVisible(privacy, { viewerIsCoach = false, isFriend = false, isSelf = false } = {}) {
  if (isSelf || viewerIsCoach) return true;
  const v = readPrivacy(typeof privacy === 'string' ? privacy : JSON.stringify(privacy || {})).photo;
  if (v === 'everyone') return true;
  if (v === 'friends') return !!isFriend;
  return false;
}
