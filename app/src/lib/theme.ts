import { Platform } from 'react-native';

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
let current: 'light' | 'dark' = 'light';
export const currentScheme = () => current;
export function applyPalette(scheme: 'light' | 'dark') {
  current = scheme;
  Object.assign(colors, scheme === 'dark' ? dark : light);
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

const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const baghdad = (t: number) => new Date(t + 3 * 3600000);

export function fmtDate(t: number, withYear = false) {
  const d = baghdad(t);
  return `${arNum(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]}${withYear ? ' ' + arNum(d.getUTCFullYear()) : ''}`;
}
export function fmtTime(t: number) {
  const d = baghdad(t);
  let h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const pm = h >= 12;
  h = h % 12 || 12;
  return `${arNum(h)}:${arNum(String(m).padStart(2, '0'))} ${pm ? 'م' : 'ص'}`;
}
export function fmtDay(t: number) {
  const d = baghdad(t);
  return `${DAYS[d.getUTCDay()]} ${arNum(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]}`;
}
export function fmtRelative(t: number) {
  const diff = Date.now() - t;
  if (diff < 60000) return 'الآن';
  if (diff < 3600000) return `قبل ${arNum(Math.floor(diff / 60000))} د`;
  const today = baghdad(Date.now());
  const d = baghdad(t);
  if (d.toDateString() === today.toDateString()) return fmtTime(t);
  if (diff < 2 * 86400000 && today.getUTCDate() - d.getUTCDate() === 1) return 'أمس';
  if (diff < 7 * 86400000) return DAYS[d.getUTCDay()];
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
  if (bytes < 1024 * 1024) return `${arNum(Math.max(1, Math.round(bytes / 1024)))} ك.ب`;
  return `${arNum((bytes / 1024 / 1024).toFixed(1)).replace('.', '.')} م.ب`;
}
export function greeting() {
  const h = baghdad(Date.now()).getUTCHours();
  return h < 12 ? 'صباح الخير' : 'مساء الخير';
}
export const initial = (name?: string) => (name || '؟').trim().charAt(0);

// الاتجاهات: على الموبايل نستخدم start/end (تتبع RTL)، وعلى الويب right/left لأن الويب ما يقلبها
const WEB = Platform.OS === 'web';
export const dir = {
  start: (n: number) => (WEB ? { right: n } : { start: n }),
  end: (n: number) => (WEB ? { left: n } : { end: n }),
  bottomStart: (n: number) => (WEB ? { borderBottomRightRadius: n } : { borderBottomStartRadius: n }),
  bottomEnd: (n: number) => (WEB ? { borderBottomLeftRadius: n } : { borderBottomEndRadius: n })
};
// داخل صندوق اتجاهه من اليسار لليمين (مثل مقارنة الصور): يسار حقيقي على الويب والموبايل
export const ltr = {
  left: (n: number) => (WEB ? { left: n } : { start: n }),
  right: (n: number) => (WEB ? { right: n } : { end: n })
};
