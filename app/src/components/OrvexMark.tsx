// رمز أورفيكس: حلقة بثلاثة أرباع + زاوية مربعة تطلع برا الدائرة (نفس هندسة الهوية المعتمدة)
import React from 'react';
import Svg, { G, Path } from 'react-native-svg';

const R = 48, r = 26, gap = 4, shift = 4;
const g = gap / 2;
const oy = -Math.sqrt(R * R - g * g), iy = -Math.sqrt(r * r - g * g);
const ox = Math.sqrt(R * R - g * g), ix = Math.sqrt(r * r - g * g);
const RING = `M${ox},${g} A${R},${R} 0 1 1 ${-g},${oy} V${iy} A${r},${r} 0 1 0 ${ix},${g} Z`;
const s = shift;
const VERTEX = `M${g + s},${-R - s} H${R + s} V${-g - s} H${r + s} V${-r - s} H${g + s} Z`;

export function OrvexMark({ size = 40, ring = '#FFFFFF', vertex = '#B9BFC8' }: { size?: number; ring?: string; vertex?: string }) {
  // المربع المحيط: من -R إلى R+shift
  const w = 2 * R + s;
  return (
    <Svg width={size} height={size} viewBox={`${-R} ${-R - s} ${w} ${w}`}>
      <G>
        <Path d={RING} fill={ring} />
        <Path d={VERTEX} fill={vertex} />
      </G>
    </Svg>
  );
}

export const ORVEX = {
  site: 'https://orvexhq.cc',
  siteLabel: 'orvexhq.cc',
  instagram: 'https://instagram.com/orvex.io',
  igHandle: '@orvex.io',
  dm: 'https://ig.me/m/orvex.io',
  colors: { obsidian: '#0B0C0E', graphite: '#1C1F24', steel: '#5F6772', silver: '#B9BFC8', mist: '#EEF0F3' }
};
