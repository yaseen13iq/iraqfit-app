import { Platform } from 'react-native';
import { tr, months, weekdays, isRTL, setWhenFormatter } from './i18n';

// هوية التطبيق: نفس هوية صفحة التطبيق app.iraqfit.com
// فاتح وداكن. «colors» كائن واحد تتبدّل قيمه حسب الوضع (lib/appearance.tsx يبدّله ويعيد رسم الشاشات)
export const light = {
  bg: '#F5F5F7',
  card: '#FFFFFF',
  ink: '#111114', // سطح داكن دائماً (المكالمة، الفيديو، البطاقات الداكنة)
  inkSoft: '#1E1E24',
  inkLine: '#2A2A33',
  night: '#111114', // خلفية داكنة جداً بكل الأوضاع
  strong: '#111114', // التحديد والأزرار الأساسية (يقلب بالداكن)
  onStrong: '#FFFFFF',
  text: '#111114',
  text2: '#3F3F46',
  label: '#5F6068',
  muted: '#6E6E76',
  faint: '#8E8E96',
  chevron: '#C4C4CC',
  line: '#EDEDF2',
  field: '#E8E8ED',
  bubble: '#F0F0F4',
  avatarBg: '#E4E4EA',
  placeholder: '#E8E8EE',
  pressed: '#ECECF1',
  barBg: '#F7F7FA',
  pinnedBg: '#F3F3F8',
  track: '#DCDCE3',
  handle: '#D4D4DB',
  sheetBg: '#F5F5F7',
  accent: '#4F46E5',
  accentSoft: '#EEF0FF',
  success: '#1F9D55',
  successSoft: '#EAF7EF',
  online: '#34C759',
  warn: '#B54708',
  warnSoft: '#FEF0C7',
  noteBg: '#FFF8E6',
  noteText: '#5C3B0B',
  danger: '#D92D20',
  dangerSoft: '#FDECEC',
  white: '#FFFFFF'
};
export type Palette = typeof light;
export const dark: Palette = {
  bg: '#000000',
  card: '#1C1C1E',
  ink: '#1C1C22',
  inkSoft: '#26262E',
  inkLine: '#33333D',
  night: '#0B0B0D',
  strong: '#F2F2F7',
  onStrong: '#111114',
  text: '#F2F2F7',
  text2: '#D4D4D8',
  label: '#A0A0A8',
  muted: '#9A9AA2',
  faint: '#7C7C85',
  chevron: '#5A5A62',
  line: '#2C2C30',
  field: '#2A2A2E',
  bubble: '#262629',
  avatarBg: '#3A3A42',
  placeholder: '#2A2A30',
  pressed: '#2A2A30',
  barBg: '#141416',
  pinnedBg: '#141418',
  track: '#3A3A40',
  handle: '#48484F',
  sheetBg: '#111113',
  accent: '#7A72FF',
  accentSoft: '#25234A',
  success: '#30D158',
  successSoft: '#12301D',
  online: '#30D158',
  warn: '#FFB340',
  warnSoft: '#3A2A0B',
  noteBg: '#2E2614',
  noteText: '#F5D9A0',
  danger: '#FF453A',
  dangerSoft: '#3B1513',
  white: '#FFFFFF'
};
export const colors: Palette = { ...light };
// ألوان التطبيق (الثيم): لون أساسي لكل وضع + خلفيته الخفيفة
export const ACCENTS: Record<string, { name: string; light: string; dark: string; softL: string; softD: string }> = {
  indigo: { name: 'نيلي', light: '#4F46E5', dark: '#7A72FF', softL: '#EEF0FF', softD: '#25234A' },
  blue: { name: 'أزرق', light: '#2563EB', dark: '#4C8DFF', softL: '#E8F0FF', softD: '#13284A' },
  teal: { name: 'فيروزي', light: '#0E9384', dark: '#2ED3B7', softL: '#E6F7F4', softD: '#0E2E2A' },
  green: { name: 'أخضر', light: '#16A34A', dark: '#34D27B', softL: '#E8F7EE', softD: '#11301D' },
  purple: { name: 'بنفسجي', light: '#7C3AED', dark: '#A78BFA', softL: '#F2ECFF', softD: '#2A1F4A' },
  pink: { name: 'وردي', light: '#DB2777', dark: '#F472B6', softL: '#FDEBF4', softD: '#3D1529' },
  orange: { name: 'برتقالي', light: '#EA580C', dark: '#FB8B4B', softL: '#FFEFE5', softD: '#3D2110' },
  red: { name: 'أحمر', light: '#DC2626', dark: '#F87171', softL: '#FDECEC', softD: '#3B1513' }
};
let current: 'light' | 'dark' = 'light';
let currentAccent = 'indigo';
export const currentScheme = () => current;
export const currentAccentKey = () => currentAccent;
export function applyPalette(scheme: 'light' | 'dark', accent = currentAccent) {
  current = scheme;
  currentAccent = ACCENTS[accent] ? accent : 'indigo';
  const a = ACCENTS[currentAccent];
  Object.assign(colors, scheme === 'dark' ? dark : light, scheme === 'dark' ? { accent: a.dark, accentSoft: a.softD } : { accent: a.light, accentSoft: a.softL });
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
