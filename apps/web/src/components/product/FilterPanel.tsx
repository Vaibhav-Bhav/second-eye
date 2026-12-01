import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { getSwatchStyle } from './ProductCard';

const DEFAULT_CATEGORIES = ['Eyeglasses', 'Computer Lens'];
const DEFAULT_GENDERS = ['Men', 'Women', 'Unisex', 'Kids'];
const DEFAULT_FRAME_SHAPES = ['Rectangle', 'Cat Eye', 'Square', 'Round', 'Wayfarer'];
const DEFAULT_FRAME_SIZES = ['Small', 'Medium', 'Large'];
const DEFAULT_BRANDS = ['Specs Air', 'Second Eye'];
const DEFAULT_FRAME_COLORS = [
  'Black',
  'Blue',
  'Brown',
  'Green',
  'Grey',
  'Purple',
  'Red',
  'Pink',
  'Gold',
  'Transparent',
  'Peach',
  'White',
  'Orange',
];
const DEFAULT_MATERIALS = ['TR90', 'Acetate'];
const ORDERED_PRICES = ['Under ₹1000', '₹1000 - ₹1999', '₹2000 - ₹2999', '₹3000 & Above'];

function buildOptions(
  facetMap: Record<string, number> | undefined,
  defaults: string[],
  selectedValues: string[],
  preferredOrder?: string[]
): Array<{ label: string; count?: number }> {
  const counts = facetMap ?? {};
  const entries = Object.entries(counts);

  // Merge non-zero facet keys + any currently selected values so users can always uncheck
  const merged = new Map<string, number | undefined>();

  if (entries.length > 0) {
    for (const [label, cnt] of entries) {
      if (cnt > 0) merged.set(label, cnt);
    }
  } else {
    for (const d of defaults) {
      merged.set(d, undefined);
    }
  }

  for (const sel of selectedValues) {
    const exists = Array.from(merged.keys()).some(
      (k) => k.toLowerCase() === sel.toLowerCase()
    );
    if (!exists) {
      merged.set(sel, counts[sel] ?? 0);
    }
  }

  const list = Array.from(merged.entries()).map(([label, count]) => ({ label, count }));

  if (preferredOrder) {
    const orderIdx = (label: string) => {
      const idx = preferredOrder.findIndex((p) => p.toLowerCase() === label.toLowerCase());
      return idx === -1 ? 999 : idx;
    };
    list.sort((a, b) => orderIdx(a.label) - orderIdx(b.label) || a.label.localeCompare(b.label));
  } else {
    list.sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || a.label.localeCompare(b.label));
  }

  return list;
}

export default function FilterPanel({
  onClose,
  facets,
}: {
  onClose?: () => void;
  facets?: Record<string, Record<string, number>>;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [localParams, setLocalParams] = useState<URLSearchParams>(
    new URLSearchParams(searchParams)
  );

  // Sync local state when searchParams change externally (e.g. navbar link click)
  useEffect(() => {
    setLocalParams(new URLSearchParams(searchParams));
  }, [searchParams]);

  const getSelected = (param: string): string[] => {
    const current = localParams.get(param);
    if (!current) return [];
    return current.split(',').map((s) => s.trim()).filter(Boolean);
  };

  const handleCheck = (param: string, value: string, checked: boolean) => {
    const newParams = new URLSearchParams(localParams);
    const currentArray = getSelected(param);
    const valLower = value.toLowerCase();

    let nextArray: string[];
    if (checked) {
      if (!currentArray.some((v) => v.toLowerCase() === valLower)) {
        nextArray = [...currentArray, value];
      } else {
        nextArray = currentArray;
      }
    } else {
      nextArray = currentArray.filter((v) => v.toLowerCase() !== valLower);
    }

    if (nextArray.length > 0) {
      newParams.set(param, nextArray.join(','));
    } else {
      newParams.delete(param);
    }

    setLocalParams(newParams);
  };

  const isChecked = (param: string, value: string) => {
    const valLower = value.toLowerCase();
    return getSelected(param).some((v) => v.toLowerCase() === valLower);
  };

  const handleApplyFilters = () => {
    setSearchParams(localParams);
    onClose?.();
  };

  const handleClearFilters = () => {
    const preserved = new URLSearchParams();
    const search = searchParams.get('search') || searchParams.get('q');
    const sort = searchParams.get('sort');
    if (search) preserved.set('search', search);
    if (sort) preserved.set('sort', sort);
    setLocalParams(preserved);
    setSearchParams(preserved);
    onClose?.();
  };

  const categoryOptions = useMemo(
    () => buildOptions(facets?.categories, DEFAULT_CATEGORIES, getSelected('category')),
    [facets?.categories, localParams]
  );

  const priceOptions = useMemo(
    () =>
      buildOptions(
        facets?.priceRanges,
        ORDERED_PRICES,
        getSelected('priceRange'),
        ORDERED_PRICES
      ),
    [facets?.priceRanges, localParams]
  );

  const genderOptions = useMemo(() => {
    // Include Men and Women whenever Unisex frames exist so shoppers can filter Men/Women + Unisex
    const rawGenders = { ...(facets?.genders ?? {}) };
    if ((rawGenders.Unisex ?? 0) > 0) {
      rawGenders.Men = (rawGenders.Men ?? 0) + (rawGenders.Unisex ?? 0);
      rawGenders.Women = (rawGenders.Women ?? 0) + (rawGenders.Unisex ?? 0);
    }
    return buildOptions(rawGenders, DEFAULT_GENDERS, getSelected('gender'), DEFAULT_GENDERS);
  }, [facets?.genders, localParams]);

  const shapeOptions = useMemo(
    () => buildOptions(facets?.frameShapes, DEFAULT_FRAME_SHAPES, getSelected('frameShape')),
    [facets?.frameShapes, localParams]
  );

  const sizeOptions = useMemo(
    () =>
      buildOptions(
        facets?.sizes,
        DEFAULT_FRAME_SIZES,
        getSelected('frameSize'),
        DEFAULT_FRAME_SIZES
      ),
    [facets?.sizes, localParams]
  );

  const brandOptions = useMemo(
    () => buildOptions(facets?.brands, DEFAULT_BRANDS, getSelected('brand')),
    [facets?.brands, localParams]
  );

  const colorOptions = useMemo(
    () =>
      buildOptions(
        facets?.colors,
        DEFAULT_FRAME_COLORS,
        getSelected('frameColor'),
        DEFAULT_FRAME_COLORS
      ),
    [facets?.colors, localParams]
  );

  const materialOptions = useMemo(
    () =>
      buildOptions(facets?.materials, DEFAULT_MATERIALS, getSelected('material'), DEFAULT_MATERIALS),
    [facets?.materials, localParams]
  );

  const renderSection = (
    title: string,
    param: string,
    options: Array<{ label: string; count?: number }>,
    isColorSection = false
  ) => {
    if (options.length === 0) return null;

    return (
      <div className="mb-6">
        <h3 className="font-bold text-sm uppercase tracking-wider text-[#3A4A52] mb-3">
          {title}
        </h3>
        <div className="space-y-3">
          {options.map(({ label, count }) => (
            <label key={label} className="flex items-center gap-3 cursor-pointer group">
              <div className="relative flex items-center justify-center shrink-0">
                <input
                  type="checkbox"
                  checked={isChecked(param, label)}
                  onChange={(e) => handleCheck(param, label, e.target.checked)}
                  className="peer sr-only"
                />
                <div className="w-5 h-5 rounded border border-[#3A4A52]/20 bg-white peer-checked:bg-[#3B062C] peer-checked:border-[#3B062C] transition-colors" />
                <svg
                  className="absolute w-3 h-3 text-white pointer-events-none opacity-0 peer-checked:opacity-100 transition-opacity"
                  viewBox="0 0 14 10"
                  fill="none"
                >
                  <path
                    d="M1 5L4.5 8.5L13 1"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <div className="flex-1 flex items-center justify-between gap-2 min-w-0">
                <span className="text-sm font-medium text-[#3A4A52]/80 group-hover:text-[#3A4A52] transition-colors flex items-center truncate">
                  {isColorSection && (
                    <span
                      className={`w-3.5 h-3.5 rounded-full inline-block mr-2 shrink-0 ${
                        ['transparent', 'white'].includes(label.toLowerCase())
                          ? 'border border-neutral-300'
                          : 'border border-black/10'
                      }`}
                      style={getSwatchStyle(label)}
                    />
                  )}
                  <span className="truncate">{label}</span>
                </span>
                {typeof count === 'number' && (
                  <span className="text-xs text-neutral-400 font-medium tabular-nums shrink-0">
                    ({count})
                  </span>
                )}
              </div>
            </label>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full w-full">
      <div className="flex-1 overflow-y-auto px-4 py-2">
        {renderSection('Categories', 'category', categoryOptions)}
        {renderSection('Price', 'priceRange', priceOptions)}
        {renderSection('Gender', 'gender', genderOptions)}
        {renderSection('Frame Shape', 'frameShape', shapeOptions)}
        {renderSection('Frame Size', 'frameSize', sizeOptions)}
        {renderSection('Brand', 'brand', brandOptions)}
        {renderSection('Frame Color', 'frameColor', colorOptions, true)}
        {renderSection('Material', 'material', materialOptions)}
      </div>

      <div className="sticky bottom-0 bg-white border-t border-neutral-200 p-4 flex flex-col gap-3">
        <button
          type="button"
          onClick={handleApplyFilters}
          className="w-full bg-[#3B062C] hover:bg-[#3B062C]/90 text-white font-bold py-3.5 rounded-xl transition-colors shadow-sm"
        >
          Apply Filters
        </button>
        <button
          type="button"
          onClick={handleClearFilters}
          className="w-full text-neutral-500 hover:text-black hover:bg-neutral-50 font-bold py-3.5 rounded-xl transition-colors border border-transparent hover:border-neutral-200"
        >
          Clear Filters
        </button>
      </div>
    </div>
  );
}
