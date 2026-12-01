// ألوان التصنيفات (تنشيف، تضخيم، لياقة...)
import { currentScheme } from './theme';

const MAP: Record<string, [string, string]> = {
  'تنشيف': ['#B54708', '#FEF0C7'],
  'تضخيم': ['#2563EB', '#E8F0FF'],
  'لياقة': ['#1F9D55', '#EAF7EF'],
  'VIP': ['#4F46E5', '#EEF0FF']
};
const EXTRA: [string, string][] = [['#9333EA', '#F5EBFF'], ['#0E7C66', '#E6F6F2'], ['#C2410C', '#FFEDD5'], ['#BE185D', '#FCE7F3']];

// بالوضع الداكن: نفس اللون بخلفية شفافة
function forScheme([fg, bg]: [string, string]): [string, string] {
  return currentScheme() === 'dark' ? [fg === '#4F46E5' ? '#A5A0FF' : fg === '#B54708' ? '#FFB340' : fg === '#2563EB' ? '#7AA7FF' : fg === '#1F9D55' ? '#30D158' : fg, fg + '33'] : [fg, bg];
}
export function tagColors(tag: string): [string, string] {
  if (MAP[tag]) return forScheme(MAP[tag]);
  let h = 0;
  for (const ch of tag) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return forScheme(EXTRA[h % EXTRA.length]);
}
