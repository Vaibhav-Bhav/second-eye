import { useCompare } from '../../contexts/CompareContext';
import { X, Scale } from 'lucide-react';
import { formatCurrencyINR } from '@secondeye/utils';

export function CompareActionBar() {
  const { selectedProducts, clearCompare, setModalOpen, toggleProduct } = useCompare();

  if (selectedProducts.length === 0) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 animate-in slide-in-from-bottom-full bg-white border-t shadow-[0_-4px_10px_-1px_rgba(0,0,0,0.1)] px-4 py-3 sm:px-6">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 overflow-hidden">
        <div className="flex items-center gap-4 overflow-x-auto pb-1 no-scrollbar">
          {selectedProducts.map((p) => {
            const cheapest = p.variants?.filter(v => v.isActive).reduce((min, v) => !min || v.sellingPrice < min.sellingPrice ? v : min, undefined as any);
            const primaryImage = cheapest?.images?.find((img: any) => img.isPrimary)?.imageUrl ?? cheapest?.images?.[0]?.imageUrl;
            
            return (
              <div key={p.id} className="relative flex items-center gap-3 rounded-lg border bg-neutral-50 p-2 pr-6 shrink-0 w-48 shadow-sm">
                <button
                  onClick={() => toggleProduct(p)}
                  className="absolute -right-2 -top-2 rounded-full bg-neutral-200 p-1 text-neutral-600 hover:bg-error hover:text-white z-10 transition-colors shadow-sm"
                  title="Remove"
                >
                  <X className="h-3 w-3" />
                </button>
                {primaryImage ? (
                  <img src={primaryImage} alt={p.productName} className="h-10 w-12 rounded object-cover" />
                ) : (
                  <div className="h-10 w-12 rounded bg-neutral-200" />
                )}
                <div className="flex flex-col overflow-hidden">
                  <span className="truncate text-xs font-bold text-neutral-800">{p.productName}</span>
                  <span className="text-xs text-neutral-500 font-medium">{cheapest ? formatCurrencyINR(cheapest.sellingPrice) : ''}</span>
                </div>
              </div>
            );
          })}
          
          {selectedProducts.length < 4 && (
            <div className="flex h-14 items-center justify-center rounded-lg border-2 border-dashed border-neutral-300 px-6 text-sm text-neutral-400 shrink-0 font-medium bg-neutral-50/50">
              Add up to {4 - selectedProducts.length} more
            </div>
          )}
        </div>
        
        <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0 ml-4">
          <button onClick={clearCompare} className="text-sm font-bold text-neutral-500 hover:text-error transition-colors hidden sm:block">
            Clear All
          </button>
          <button
            onClick={() => setModalOpen(true)}
            disabled={selectedProducts.length < 2}
            className="flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
          >
            <Scale className="h-4 w-4" />
            Compare
          </button>
        </div>
      </div>
    </div>
  );
}
