export interface LensPackageDefinition {
  id: string;
  name: string;
  description: string;
  price: number;
  features: string[];
  category: 'single_vision_group' | 'progressive_group';
  display_order: number;
}

export interface LensAddonDefinition {
  id: string;
  name: string;
  description: string;
  price: number;
  is_default: boolean;
}

/**
 * Single Vision, Zero Power, Reading:
 * - Standard Blue Protection: ₹999
 * - Premium Low Reflection Blue: ₹1,499
 * - Driving Lenses: ₹2,000
 * - High Index: ₹2,499
 *
 * Progressive, Bifocal:
 * - Wider Blue Protection: ₹1,499
 * - Premium Low Reflection: ₹2,000
 * - Night Driving: ₹2,499
 * - High Index: ₹2,999
 */
export const REVISED_LENS_PACKAGES: LensPackageDefinition[] = [
  // Single Vision Group (Single Vision, Zero Power, Reading)
  {
    id: '8a000001-0000-0000-0000-000000000001',
    name: 'Standard BLUE Protection',
    description: 'Standard everyday blue light blocking protection',
    price: 999,
    features: ['Blue Light Block', 'UV400 Shield', 'Scratch Resistant'],
    category: 'single_vision_group',
    display_order: 1,
  },
  {
    id: '8a000001-0000-0000-0000-000000000002',
    name: 'Premium Low Reflection BLUE Protection',
    description: 'Crystal clear low reflection coating with smudge shield',
    price: 1499,
    features: ['Easy to Clean', 'Anti-Glare', 'Blue Light Block'],
    category: 'single_vision_group',
    display_order: 2,
  },
  {
    id: '8a000001-0000-0000-0000-000000000003',
    name: 'Driving Lenses',
    description: 'Specialized contrast-enhancing anti-glare for night and day driving',
    price: 2000,
    features: ['Drive Coat', 'Blue Light Block', 'Low Reflection'],
    category: 'single_vision_group',
    display_order: 3,
  },
  {
    id: '8a000001-0000-0000-0000-000000000004',
    name: 'High Index Lenses',
    description: 'Ultra-thin lightweight high index lenses for higher powers',
    price: 2499,
    features: ['Thinnest Lens', 'Blue Light Block', 'Low Reflection', 'Smudge Resistance'],
    category: 'single_vision_group',
    display_order: 4,
  },
  // Progressive Group (Progressive Lenses, Bifocal)
  {
    id: '8a000002-0000-0000-0000-000000000001',
    name: 'Wider BLUE Protection',
    description: 'Multifocal corridor with everyday digital blue protection',
    price: 1499,
    features: ['Standard Corridor', 'Blue Light Block', 'Anti-Glare'],
    category: 'progressive_group',
    display_order: 1,
  },
  {
    id: '8a000002-0000-0000-0000-000000000002',
    name: 'Wider Low Reflection BLUE Protection',
    description: 'Expanded viewing zones with minimal side distortion',
    price: 2000,
    features: ['Wider Corridor', 'Blue Light Block', 'Easy to Clean'],
    category: 'progressive_group',
    display_order: 2,
  },
  {
    id: '8a000002-0000-0000-0000-000000000003',
    name: 'Night Driving Lenses',
    description: 'Optimized multi-distance corridor with anti-headlight drivecoat',
    price: 2499,
    features: ['Drivecoat', 'Blue Light Block', 'Anti-Glare'],
    category: 'progressive_group',
    display_order: 3,
  },
  {
    id: '8a000002-0000-0000-0000-000000000004',
    name: 'High Index Lenses',
    description: 'Ultra-light thin progressive lenses with high aesthetic appeal',
    price: 2999,
    features: ['Thinnest Lenses', 'Blue Light Block', 'Drive Coat', 'Smudge Resistance'],
    category: 'progressive_group',
    display_order: 4,
  },
];

export const LENS_PRICE_MAP: Record<string, number> = {
  '8a000001-0000-0000-0000-000000000001': 999,
  '8a000001-0000-0000-0000-000000000002': 1499,
  '8a000001-0000-0000-0000-000000000003': 2000,
  '8a000001-0000-0000-0000-000000000004': 2499,
  '8a000002-0000-0000-0000-000000000001': 1499,
  '8a000002-0000-0000-0000-000000000002': 2000,
  '8a000002-0000-0000-0000-000000000003': 2499,
  '8a000002-0000-0000-0000-000000000004': 2999,
};

export const REVISED_LENS_ADDONS: Record<string, LensAddonDefinition[]> = {
  single_vision_group: [
    { id: 'addon_sv_clear', name: 'Clear (Default)', description: 'Transparent optical lenses suitable for day and night use', price: 0, is_default: true },
    { id: 'addon_sv_photo', name: 'Photochromatic', description: 'Lenses turn dark like sunglasses outdoors in sunlight and stay clear indoors', price: 500, is_default: false },
  ],
  progressive_group: [
    { id: 'addon_prog_clear', name: 'Clear (Default)', description: 'Transparent multifocal lenses suitable for day and night use', price: 0, is_default: true },
    { id: 'addon_prog_photo', name: 'Photochromatic', description: 'Multifocal lenses darken outdoors under UV light and return clear indoors', price: 1000, is_default: false },
  ],
};
