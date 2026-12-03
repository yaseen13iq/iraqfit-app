import { Platform } from 'react-native';
import { tr, months, weekdays, isRTL, setWhenFormatter } from './i18n';

// هوية التطبيق: نفس هوية صفحة التطبيق app.iraqfit.com
// فاتح وداكن. «colors» كائن واحد تتبدّل قيمه حسب الوضع (lib/appearance.tsx يبدّله ويعيد رسم الشاشات)
export const light = {
  // ألوان آبل الرسمية للواجهات المجمّعة (Grouped): خلفية رمادية فاتحة، وبطاقات بيضاء
  bg: '#F2F2F7',
  card: '#FFFFFF',
  ink: '#1C1C1E', // سطح داكن دائماً (المكالمة، الفيديو)
  inkSoft: '#2C2C2E',
  inkLine: '#3A3A3C',
  night: '#000000',
  strong: '#000000',
  onStrong: '#FFFFFF',
  text: '#000000',
  text2: '#1C1C1E',
  label: '#3C3C43',
  muted: '#6C6C70',
  faint: '#8E8E93',
  chevron: '#C4C4C7',
  line: '#E5E5EA',
  field: '#EFEFF4',
  bubble: '#E9E9EB',
  avatarBg: '#E5E5EA',
  placeholder: '#8E8E93',
  pressed: '#E5E5EA',
  barBg: '#F9F9F9',
  pinnedBg: '#F2F2F7',
  track: '#E5E5EA',
  handle: '#C7C7CC',
  sheetBg: '#F2F2F7',
  accent: '#4F46E5',
  accentSoft: '#EEF0FF',
  success: '#248A3D',
  successSoft: '#E8F6EC',
  online: '#34C759',
  warn: '#C93400',
  warnSoft: '#FFF1E0',
  noteBg: '#FFF8E6',
  noteText: '#5C3B0B',
  danger: '#FF3B30',
  dangerSoft: '#FFEBEA',
  white: '#FFFFFF',
  // بطاقة البطل (الاشتراك، الجدول، التقدّم): بلون التطبيق بالفاتح، ونسخة غامقة منه بالداكن
  hero: '#4F46E5',
  heroSoft: 'rgba(255,255,255,0.16)',
  heroLine: 'rgba(255,255,255,0.24)',
  heroMuted: 'rgba(255,255,255,0.78)'
};
export type Palette = typeof light;
export const dark: Palette = {
  // أسود حقيقي مثل الآيفون (خلفية #000)، والبطاقات بدرجات آبل الرسمية فوقه
  bg: '#000000',
  card: '#1C1C1E',
  ink: '#1C1C1E',
  inkSoft: '#2C2C2E',
  inkLine: '#3A3A3C',
  night: '#000000',
  strong: '#FFFFFF',
  onStrong: '#000000',
  text: '#FFFFFF',
  text2: '#E5E5EA',
  label: '#AEAEB2',
  muted: '#98989F',
  faint: '#7C7C82',
  chevron: '#48484A',
  line: '#2C2C2E',
  field: '#2C2C2E',
  bubble: '#26252A',
  avatarBg: '#3A3A3C',
  placeholder: '#7C7C82',
  pressed: '#2C2C2E',
  barBg: '#121212',
  pinnedBg: '#1C1C1E',
  track: '#3A3A3C',
  handle: '#48484A',
  sheetBg: '#1C1C1E',
  accent: '#7A72FF',
  accentSoft: '#22204A',
  success: '#30D158',
  successSoft: '#0F2A17',
  online: '#30D158',
  warn: '#FF9F0A',
  warnSoft: '#33220A',
  noteBg: '#2B2310',
  noteText: '#F5D9A0',
  danger: '#FF453A',
  dangerSoft: '#3A1412',
  white: '#FFFFFF',
  hero: '#221F4A',
  heroSoft: 'rgba(255,255,255,0.10)',
  heroLine: 'rgba(255,255,255,0.16)',
  heroMuted: 'rgba(255,255,255,0.74)'
};
export const colors: Palette = { ...light };
// ألوان التطبيق (الثيم): لون أساسي لكل وضع + خلفيته الخفيفة
// ألوان التطبيق اللي يختار منها المشترك (5 ألوان): لون عراق فيت الأساسي + 4 من ألوان آبل
export const ACCENTS: Record<string, { name: string; light: string; dark: string; softL: string; softD: string }> = {
  indigo: { name: 'عراق فيت', light: '#4F46E5', dark: '#7A72FF', softL: '#EEF0FF', softD: '#22204A' },
  blue: { name: 'أزرق', light: '#007AFF', dark: '#0A84FF', softL: '#E5F1FF', softD: '#0B2440' },
  green: { name: 'أخضر', light: '#28A745', dark: '#30D158', softL: '#E8F6EC', softD: '#0F2A17' },
  orange: { name: 'برتقالي', light: '#F07800', dark: '#FF9F0A', softL: '#FFF1E0', softD: '#33220A' },
  pink: { name: 'وردي', light: '#E6194B', dark: '#FF375F', softL: '#FFE8EE', softD: '#3A1220' }
};
let current: 'light' | 'dark' = 'light';
let currentAccent = 'indigo';
export const currentScheme = () => current;
export const currentAccentKey = () => currentAccent;
export function applyPalette(scheme: 'light' | 'dark', accent = currentAccent) {
  current = scheme;
  currentAccent = ACCENTS[accent] ? accent : 'indigo';
  const a = ACCENTS[currentAccent];
  Object.assign(colors, scheme === 'dark' ? dark : light, scheme === 'dark' ? { accent: a.dark, accentSoft: a.softD, hero: mix(a.dark, '#000000', 0.7) } : { accent: a.light, accentSoft: a.softL, hero: a.light });
}
// خلط لونين (للبطاقة الرئيسية بالوضع الداكن)
function mix(c1: string, c2: string, t: number) {
  const p = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const a = p(c1); const b = p(c2);
  return '#' + a.map((x, i) => Math.round(x * (1 - t) + b[i] * t).toString(16).padStart(2, '0')).join('');
}

export const fonts = {
  regular: 'IBMPlexSansArabic_400Regular',
  medium: 'IBMPlexSansArabic_500Medium',
  semibold: 'IBMPlexSansArabic_600SemiBold',
  bold: 'IBMPlexSansArabic_700Bold'
};

export const radius = { sm: 12, md: 18, lg: 24, xl: 28, pill: 999 };

// الأرقام بالإنجليزي (123) بكل التطبيق، والتواريخ بأسماء الأشهر العراقية
export const arNum = (n: number | string) => String(n);

const baghdad = (t: number) => new Date(t + 3 * 3600000);

export function fmtDate(t: number, withYear = false) {
  const d = baghdad(t);
  return `${arNum(d.getUTCDate())} ${months()[d.getUTCMonth()]}${withYear ? ' ' + arNum(d.getUTCFullYear()) : ''}`;
}
export function fmtTime(t: number) {
  const d = baghdad(t);
  let h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const pm = h >= 12;
  h = h % 12 || 12;
  return `${arNum(h)}:${arNum(String(m).padStart(2, '0'))} ${pm ? tr('م') : tr('ص')}`;
}
// وقت من دقائق اليوم (مثل أوقات رد المدرب)
export function fmtMinutes(min: number) {
  let h = Math.floor(min / 60) % 24;
  const m = min % 60;
  const pm = h >= 12;
  h = h % 12 || 12;
  return `${arNum(h)}:${arNum(String(m).padStart(2, '0'))} ${pm ? tr('م') : tr('ص')}`;
}
export function fmtDay(t: number) {
  const d = baghdad(t);
  return `${weekdays()[d.getUTCDay()]} ${arNum(d.getUTCDate())} ${months()[d.getUTCMonth()]}`;
}
export function fmtRelative(t: number) {
  const diff = Date.now() - t;
  if (diff < 60000) return tr('الآن');
  if (diff < 3600000) return tr('قبل {0} د', arNum(Math.floor(diff / 60000)));
  const today = baghdad(Date.now());
  const d = baghdad(t);
  if (d.toDateString() === today.toDateString()) return fmtTime(t);
  if (diff < 2 * 86400000 && today.getUTCDate() - d.getUTCDate() === 1) return tr('أمس');
  if (diff < 7 * 86400000) return weekdays()[d.getUTCDay()];
  return fmtDate(t);
}
export function fmtDuration(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const body = h ? `${arNum(h)}:${arNum(String(mm).padStart(2, '0'))}:${arNum(String(s % 60).padStart(2, '0'))}` : `${arNum(mm)}:${arNum(String(s % 60).padStart(2, '0'))}`;
  // عزل الاتجاه حتى تظهر الدقائق قبل الثواني داخل النص العربي
  return `\u2066${body}\u2069`;
}
export function fmtSize(bytes?: number) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return tr('{0} ك.ب', arNum(Math.max(1, Math.round(bytes / 1024))));
  return tr('{0} م.ب', arNum((bytes / 1024 / 1024).toFixed(1)));
}
export function greeting() {
  const h = baghdad(Date.now()).getUTCHours();
  return h < 12 ? tr('صباح الخير') : tr('مساء الخير');
}
export const initial = (name?: string) => (name || '؟').trim().charAt(0);

// الاتجاهات: على الموبايل نستخدم start/end (تتبع RTL)، وعلى الويب right/left لأن الويب ما يقلبها
// وبالإنكليزي (من اليسار لليمين) تنقلب
const WEB = Platform.OS === 'web';
export const dir = {
  start: (n: number) => (WEB ? (isRTL() ? { right: n } : { left: n }) : { start: n }),
  end: (n: number) => (WEB ? (isRTL() ? { left: n } : { right: n }) : { end: n }),
  bottomStart: (n: number) => (WEB ? (isRTL() ? { borderBottomRightRadius: n } : { borderBottomLeftRadius: n }) : { borderBottomStartRadius: n }),
  bottomEnd: (n: number) => (WEB ? (isRTL() ? { borderBottomLeftRadius: n } : { borderBottomRightRadius: n }) : { borderBottomEndRadius: n })
};
// أيقونات الاتجاه: «رجوع» و«التالي» تنقلب حسب اللغة
export const chev = {
  get back() { return isRTL() ? 'chevron-forward' : 'chevron-back'; },
  get next() { return isRTL() ? 'chevron-back' : 'chevron-forward'; }
} as { readonly back: 'chevron-forward' | 'chevron-back'; readonly next: 'chevron-forward' | 'chevron-back' };
// داخل صندوق اتجاهه من اليسار لليمين (مثل مقارنة الصور): يسار حقيقي على الويب والموبايل
export const ltr = {
  left: (n: number) => (WEB ? { left: n } : { start: n }),
  right: (n: number) => (WEB ? { right: n } : { end: n })
};

// تاريخ ووقت الموعد بنصوص الخادم المترجمة
setWhenFormatter((t) => `${fmtDay(t)} · ${fmtTime(t)}`);
