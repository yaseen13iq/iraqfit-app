// خلفيات المحادثة: نقشات رياضية مرسومة، تدرجات، أو صورة من الألبوم
export type Wall =
  | { id: string; kind: 'none' }
  | { id: string; kind: 'pattern'; light: [string, string]; dark: [string, string] } // [الخلفية، لون النقشة]
  | { id: string; kind: 'gradient'; light: [string, string, string]; dark: [string, string, string] }
  | { id: string; kind: 'photo' };

export const WALLS: Wall[] = [
  { id: 'none', kind: 'none' },
  { id: 'mist', kind: 'pattern', light: ['#DCE3EC', '#B5C1D1'], dark: ['#0F141B', '#1E2733'] },
  { id: 'mint', kind: 'pattern', light: ['#D5EDE2', '#A9D6C2'], dark: ['#0D1A15', '#173026'] },
  { id: 'lavender', kind: 'pattern', light: ['#E3DFF6', '#C2BAEA'], dark: ['#13111F', '#221E3A'] },
  { id: 'peach', kind: 'pattern', light: ['#F6E3D6', '#E8C2A6'], dark: ['#1C140F', '#33251A'] },
  { id: 'sky', kind: 'pattern', light: ['#D6E8F6', '#A9CCE8'], dark: ['#0D1620', '#17293A'] },
  { id: 'graphite', kind: 'pattern', light: ['#E6E6EA', '#C9C9D1'], dark: ['#111113', '#202024'] },
  { id: 'aurora', kind: 'gradient', light: ['#A8E6CF', '#B5C7F5', '#E5B8F4'], dark: ['#0E3B33', '#1B2457', '#3B1650'] },
  { id: 'sunset', kind: 'gradient', light: ['#FFD3A5', '#FFAAA6', '#D5A6FF'], dark: ['#4A2A12', '#4A1630', '#2B1A4A'] },
  { id: 'ocean', kind: 'gradient', light: ['#A1E3F9', '#9FB8F7', '#C3B1F7'], dark: ['#0B3347', '#14275A', '#2A2052'] },
  { id: 'forest', kind: 'gradient', light: ['#D4FC79', '#96E6A1', '#7FD1C4'], dark: ['#26401A', '#123B2B', '#0E3036'] }
];
export const wallById = (id?: string) => WALLS.find((w) => w.id === id) || WALLS[0];

// أيقونات النقشة (24×24) مرسومة خطياً: دمبل، قلب، نار، تفاحة، برق، نجمة، قنينة، ساعة
export const DOODLES = [
  'M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12',
  'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  'M12 21c-3.9 0-6-2.6-6-5.6 0-3.4 3-5.4 3.4-8.4 2 1.4 2.6 3.4 2.6 3.4S13.5 8 13 3c3.5 2.3 5 6.3 5 10.4 0 5-2.1 7.6-6 7.6z',
  'M12 7c-1-2 0-4 2-4M8 8c-3 0-4 3-4 6 0 4 3 7 5 7 1 0 2-.5 3-.5s2 .5 3 .5c2 0 5-3 5-7 0-3-1-6-4-6-1.5 0-2.5.8-4 .8S9.5 8 8 8z',
  'M13 2L4 14h7l-1 8 9-12h-7z',
  'M12 3l2.6 5.6 6 .6-4.5 4 1.3 6L12 16.3l-5.4 2.9 1.3-6-4.5-4 6-.6z',
  'M10 2h4M10 2v3l-1 2v13a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1V7l-1-2V2',
  'M12 8v5l3 2M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM10 2h4'
];
// مواقع الأيقونات داخل البلاطة 220×220: [x, y, الدوران، الحجم]
export const TILE = 220;
export const PLACES: [number, number, number, number][] = [
  [14, 12, -14, 1.3], [96, 26, 12, 1.05], [168, 8, -6, 1.2], [44, 80, 20, 1.1],
  [128, 92, -18, 1.35], [190, 120, 8, 1.0], [10, 150, 6, 1.15], [84, 168, -10, 1.25],
  [156, 176, 16, 1.1], [60, 118, -4, 0.85]
];
