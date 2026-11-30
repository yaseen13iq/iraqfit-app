// ألوان التصنيفات (تنشيف، تضخيم، لياقة...)
const MAP: Record<string, [string, string]> = {
  'تنشيف': ['#B54708', '#FEF0C7'],
  'تضخيم': ['#2563EB', '#E8F0FF'],
  'لياقة': ['#1F9D55', '#EAF7EF'],
  'VIP': ['#4F46E5', '#EEF0FF']
};
const EXTRA: [string, string][] = [['#9333EA', '#F5EBFF'], ['#0E7C66', '#E6F6F2'], ['#C2410C', '#FFEDD5'], ['#BE185D', '#FCE7F3']];

export function tagColors(tag: string): [string, string] {
  if (MAP[tag]) return MAP[tag];
  let h = 0;
  for (const ch of tag) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return EXTRA[h % EXTRA.length];
}
