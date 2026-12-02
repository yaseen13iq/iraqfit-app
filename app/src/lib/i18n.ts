// اللغات: العربية (الافتراضية)، الكوردية السورانية، الكوردية البادينية، والإنكليزية
// النص العربي نفسه هو المفتاح: tr('مرحبا') يرجع الترجمة حسب لغة المستخدم، أو العربي إذا ما موجودة
import { Platform } from 'react-native';
import en from '../i18n/en.json';
import ckb from '../i18n/ckb.json';
import kmr from '../i18n/kmr.json';
import { getDevicePrefs } from './devicePrefs';

export type Lang = 'ar' | 'ckb' | 'kmr' | 'en';
export const LANGS: { code: Lang; name: string; native: string }[] = [
  { code: 'ar', name: 'Arabic', native: 'العربية' },
  { code: 'ckb', name: 'Kurdish (Sorani)', native: 'کوردی (سۆرانی)' },
  { code: 'kmr', name: 'Kurdish (Badini)', native: 'کوردی (بادینی)' },
  { code: 'en', name: 'English', native: 'English' }
];
const DICTS: Record<Lang, Record<string, string>> = { ar: {}, en, ckb, kmr };

let lang: Lang = (getDevicePrefs().lang as Lang) || 'ar';
export const getLang = () => lang;
export const isRTL = () => lang !== 'en';
export function setLangValue(l: Lang) {
  lang = l;
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    document.documentElement.dir = isRTL() ? 'rtl' : 'ltr';
    document.documentElement.lang = l === 'ckb' || l === 'kmr' ? 'ku' : l;
  }
}
setLangValue(lang);

// tr('متبقٍّ {0} يوم', 5) → "5 days left"
export function tr(src: string, ...args: (string | number | null | undefined)[]): string {
  const s = (lang === 'ar' ? src : DICTS[lang][src]) || src;
  return args.length ? s.replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? '')) : s;
}

// أسماء الأشهر والأيام لكل لغة
const MONTHS: Record<Lang, string[]> = {
  // قرار ياسين: الأشهر بأسمائها الميلادية (يناير…ديسمبر) بكل التطبيق، مو تشرين وأيلول
  ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
  ckb: ['کانوونی دووەم', 'شوبات', 'ئازار', 'نیسان', 'ئایار', 'حوزەیران', 'تەممووز', 'ئاب', 'ئەیلوول', 'تشرینی یەکەم', 'تشرینی دووەم', 'کانوونی یەکەم'],
  kmr: ['کانوونا دووێ', 'شوبات', 'ئادار', 'نیسان', 'گولان', 'حوزەیران', 'تیرمەه', 'تەباخ', 'ئەیلوون', 'چریا ئێکێ', 'چریا دووێ', 'کانوونا ئێکێ'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
};
const DAYS: Record<Lang, string[]> = {
  ar: ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
  ckb: ['یەکشەممە', 'دووشەممە', 'سێشەممە', 'چوارشەممە', 'پێنجشەممە', 'هەینی', 'شەممە'],
  kmr: ['ئێکشەمب', 'دووشەمب', 'سێشەمب', 'چارشەمب', 'پێنجشەمب', 'ئەینی', 'شەمبی'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
};
const DAYS_SHORT: Record<Lang, string[]> = {
  ar: ['أحد', 'إثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'],
  ckb: ['یەک', 'دوو', 'سێ', 'چوار', 'پێنج', 'هەینی', 'شەممە'],
  kmr: ['ئێک', 'دوو', 'سێ', 'چار', 'پێنج', 'ئەینی', 'شەمبی'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
};
export const months = () => MONTHS[lang];
export const weekdays = () => DAYS[lang];
export const weekdaysShort = () => DAYS_SHORT[lang];
const DAYS_LETTER: Record<Lang, string[]> = {
  ar: ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'],
  ckb: ['ی', 'د', 'س', 'چ', 'پ', 'ه', 'ش'],
  kmr: ['ئ', 'د', 'س', 'چ', 'پ', 'ئە', 'ش'],
  en: ['S', 'M', 'T', 'W', 'T', 'F', 'S']
};
const MONTHS_SHORT: Record<Lang, string[]> = {
  ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
  ckb: ['کانوون2', 'شوبات', 'ئازار', 'نیسان', 'ئایار', 'حوزەیران', 'تەممووز', 'ئاب', 'ئەیلوول', 'تشرین1', 'تشرین2', 'کانوون1'],
  kmr: ['کانوون2', 'شوبات', 'ئادار', 'نیسان', 'گولان', 'حوزەیران', 'تیرمەه', 'تەباخ', 'ئەیلوون', 'چریا1', 'چریا2', 'کانوون1'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
};
export const weekdaysLetter = () => DAYS_LETTER[lang];
export const monthsShort = () => MONTHS_SHORT[lang];

// نص جاي من الخادم كمفتاح وقيم: ['ينتهي بعد {0} يوم', 3] أو قيم مثل { t: 'فيديو' } و { when: وقت }
export type TKey = [string, ...(string | number | { t: string } | { when: number })[]];
let whenFmt: (t: number) => string = (t) => new Date(t).toLocaleString();
export const setWhenFormatter = (f: (t: number) => string) => { whenFmt = f; };
export function trKey(k: TKey | undefined | null, fallback = ''): string {
  if (!k || !k.length) return fallback;
  const [key, ...args] = k;
  return tr(key, ...args.map((a) => (typeof a === 'object' && a ? ('t' in a ? tr(a.t) : whenFmt(a.when)) : a)));
}
