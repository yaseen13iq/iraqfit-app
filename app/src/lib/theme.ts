import { Platform } from 'react-native';

// هوية التطبيق: نفس هوية صفحة التطبيق app.iraqfit.com
export const colors = {
  bg: '#F5F5F7',
  card: '#FFFFFF',
  ink: '#111114',
  inkSoft: '#1E1E24',
  inkLine: '#2A2A33',
  text: '#111114',
  muted: '#6E6E76',
  faint: '#8E8E96',
  line: '#EDEDF2',
  field: '#E8E8ED',
  bubble: '#F0F0F4',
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

export const fonts = {
  regular: 'IBMPlexSansArabic_400Regular',
  medium: 'IBMPlexSansArabic_500Medium',
  semibold: 'IBMPlexSansArabic_600SemiBold',
  bold: 'IBMPlexSansArabic_700Bold'
};

export const radius = { sm: 12, md: 18, lg: 24, xl: 28, pill: 999 };

// الأرقام العربية والتواريخ بالتقويم العراقي
const AR = '٠١٢٣٤٥٦٧٨٩';
export const arNum = (n: number | string) => String(n).replace(/[0-9]/g, (d) => AR[Number(d)]);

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
  return `${arNum((bytes / 1024 / 1024).toFixed(1)).replace('.', '٫')} م.ب`;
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
