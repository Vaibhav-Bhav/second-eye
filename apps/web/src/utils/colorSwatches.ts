import type { CSSProperties } from 'react';

export const BASE_COLORS: Record<string, string> = {
  black: '#252424ff',
  blue: '#395571ff',
  brown: '#6d4f3bd8',
  green: '#3e8363ff',
  grey: '#8A8D91',
  purple: '#8855a3ff',
  red: '#b82e3eff',
  pink: '#e1afb0ff',
  gold: '#e9e139ff',
  transparent: 'transparent',
  peach: '#E6CDBA',
  white: '#F3F4F6',
  orange: '#F97316',
};

export const getSwatchStyle = (colorString?: string | null): CSSProperties => {
  const parts = (colorString || '')
    .toLowerCase()
    .replace(/transperant/g, 'transparent')
    .replace(/transparant/g, 'transparent')
    .replace(/gray/g, 'grey')
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 1 && parts[0] === 'transparent') {
    return {
      background: 'linear-gradient(135deg, #f8f9fa 0%, #e2e8f0 100%)',
      border: '1px solid #cbd5e1',
    };
  }

  const hexes = parts.map((p) => {
    if (p === 'transparent') return '#E2E8F0';
    return BASE_COLORS[p] || '#E5E7EB';
  });

  if (hexes.length === 0) {
    return { background: '#E5E7EB' };
  }
  if (hexes.length === 1) {
    return { background: hexes[0] };
  }
  if (hexes.length === 2) {
    return { background: `linear-gradient(to bottom, ${hexes[0]} 50%, ${hexes[1]} 50%)` };
  }
  // 3 or more colors
  return {
    background: `linear-gradient(to bottom, ${hexes[0]} 33.33%, ${hexes[1]} 33.33% 66.66%, ${hexes[2]} 66.66%)`,
  };
};
