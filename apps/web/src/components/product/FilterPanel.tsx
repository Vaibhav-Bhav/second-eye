import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router';

const CATEGORIES = ['Eyeglasses', 'Sunglasses', 'Computer Lens', 'Reading Lenses', 'Contact Lens', 'Clip-ons'];
const GENDERS = ['Men', 'Women', 'Unisex', 'Kids'];
const FRAME_SHAPES = ['Square', 'Rectangle', 'Cat Eye', 'Round', 'Wayfarer'];
const FRAME_SIZES = ['Small', 'Medium', 'Large'];
const BRANDS = ['Second Eye', 'MUBA', 'Specs Air'];
const FRAME_COLORS = ['Black', 'Blue', 'Brown', 'Green', 'Grey', 'Purple', 'Red', 'Pink', 'Gold', 'Transparent', 'Peach', 'White'];
const MATERIALS = ['Acetate', 'TR90'];
const PRICES = ['Under ₹1000', '₹1000 - ₹1999', '₹2000 - ₹2999', '₹3000 & Above'];

const COLOR_SWATCH_MAP: Record<string, string> = {
  Black: '#1A1A1A',
  Blue: '#2563EB',
  Brown: '#6B3E26',
  Green: '#15803D',
  Grey: '#6B7280',
  Purple: '#7E22CE',
  Red: '#DC2626',
  Pink: '#EC4899',
  Gold: '#D97706',
  Transparent: '#E5E7EB',
  Peach: '#FDBA74',
  White: '#FFFFFF',
};

export default function FilterPanel({ onClose, facets }: { onClose?: () => void; facets?: Record<string, any> }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [localParams, setLocalParams] = useState<URLSearchParams>(new URLSearchParams(searchParams));

  // Sync local state when searchParams change externally (e.g. navbar link click)
  useEffect(() => {
    setLocalParams(new URLSearchParams(searchParams));
  }, [searchParams]);

  const handleCheck = (param: string, value: string, checked: boolean) => {
    const newParams = new URLSearchParams(localParams);
    const current = newParams.get(param);
    const currentArray = current ? current.split(',').map((s) => s.trim()).filter(Boolean) : [];

    let nextArray = [];
    const valLower = (value || '').toLowerCase();
    if (checked) {
      if (!currentArray.find((v) => (v || '').toLowerCase() === valLower)) {
        nextArray = [...currentArray, value];
      } else {
        nextArray = currentArray;
      }
    } else {
      nextArray = currentArray.filter((v) => (v || '').toLowerCase() !== valLower);
    }

    if (nextArray.length > 0) {
      newParams.set(param, nextArray.join(','));
    } else {
      newParams.delete(param);
    }

    setLocalParams(newParams);
  };

  const isChecked = (param: string, value: string) => {
    const current = localParams.get(param);
    if (!current) return false;
    const currentArray = current.split(',').map((s) => s.trim().toLowerCase());
    return currentArray.includes((value || '').toLowerCase());
  };

  const handleApply = () => {
    setSearchParams(localParams);
    onClose?.();
  };

  const handleClear = () => {
    setLocalParams(new URLSearchParams());
    setSearchParams(new URLSearchParams());
    onClose?.();
  };

  const renderSection = (title: string, param: string, options: string[], isColorSection = false) => (
    <div className="mb-6">
      <h3 className="font-bold text-sm uppercase tracking-wider text-[#3A4A52] mb-3">{title}</h3>
      <div className="space-y-3">
        {options.map((option) => (
          <label key={option} className="flex items-center gap-3 cursor-pointer group">
            <div className="relative flex items-center justify-center">
              <input
                type="checkbox"
                checked={isChecked(param, option)}
                onChange={(e) => handleCheck(param, option, e.target.checked)}
                className="peer sr-only"
              />
              <div className="w-5 h-5 rounded border border-[#3A4A52]/20 bg-white peer-checked:bg-[#3B062C] peer-checked:border-[#3B062C] transition-colors" />
              <svg className="absolute w-3 h-3 text-white pointer-events-none opacity-0 peer-checked:opacity-100 transition-opacity" viewBox="0 0 14 10" fill="none">
                <path d="M1 5L4.5 8.5L13 1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="flex-1 flex justify-between items-center">
              <span className="text-sm font-medium text-[#3A4A52]/70 group-hover:text-[#3A4A52] transition-colors flex items-center">
                {isColorSection && COLOR_SWATCH_MAP[option] && (
                  <span
                    className={`w-3.5 h-3.5 rounded-full inline-block mr-2 shrink-0 ${
                      ['Transparent', 'White'].includes(option)
                        ? 'border border-neutral-300'
                        : 'border border-black/10'
                    }`}
                    style={{ backgroundColor: COLOR_SWATCH_MAP[option] }}
                  />
                )}
                {option}
              </span>
              {facets && (
                <span className="text-xs font-semibold text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
                  {param === 'category' ? (facets.categories?.[option] || 0) :
                   param === 'brand' ? (facets.brands?.[option] || 0) :
                   param === 'priceRange' ? (facets.priceRanges?.[option] || 0) :
                   param === 'gender' ? (facets.genders?.[option] || 0) :
                   param === 'frameShape' ? (facets.frameShapes?.[option] || 0) :
                   param === 'frameColor' ? (facets.colors?.[option] || 0) : 0}
                </span>
              )}
            </div>
          </label>
        ))}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col h-full w-full">
      <div className="flex-1 overflow-y-auto px-4 py-2">
        {renderSection('Categories', 'category', CATEGORIES)}
        {renderSection('Price', 'priceRange', PRICES)}
        {renderSection('Gender', 'gender', GENDERS)}
        {renderSection('Frame Shape', 'frameShape', FRAME_SHAPES)}
        {renderSection('Frame Size', 'frameSize', FRAME_SIZES)}
        {renderSection('Brand', 'brand', BRANDS)}
        {renderSection('Frame Color', 'frameColor', FRAME_COLORS, true)}
        {renderSection('Material', 'material', MATERIALS)}
      </div>

      <div className="sticky bottom-0 bg-white border-t border-neutral-200 p-4 flex flex-col gap-3">
        <button
          onClick={handleApply}
          className="w-full bg-[#3B062C] hover:bg-[#3B062C]/90 text-white font-bold py-3.5 rounded-xl transition-colors shadow-sm"
        >
          Apply Filters
        </button>
        <button
          onClick={handleClear}
          className="w-full text-neutral-500 hover:text-black hover:bg-neutral-50 font-bold py-3.5 rounded-xl transition-colors border border-transparent hover:border-neutral-200"
        >
          Clear Filters
        </button>
      </div>
    </div>
  );
}
