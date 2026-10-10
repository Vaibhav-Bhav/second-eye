import React from 'react';
import { useCompare } from '../../contexts/CompareContext';
import { X, Check } from 'lucide-react';
import { formatCurrencyINR } from '@secondeye/utils';

export function CompareModal() {
  const { selectedProducts, isModalOpen, setModalOpen, toggleProduct } = useCompare();

  if (!isModalOpen) return null;

  const attributes = [
    { key: 'image', label: '' },
    { key: 'productName', label: 'Product Name' },
    { key: 'price', label: 'Price' },
    { key: 'gender', label: 'Gender' },
    { key: 'frameShape', label: 'Frame Shape' },
    { key: 'colors', label: 'Available Colors' },
  ];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative flex max-h-full w-full max-w-5xl flex-col rounded-2xl bg-white shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b px-6 py-4 bg-surface rounded-t-2xl">
          <h2 className="text-xl font-bold font-display text-primary">Compare Frames</h2>
          <button onClick={() => setModalOpen(false)} className="rounded-full p-2 text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900 transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>
        
        <div className="flex-1 overflow-auto p-6">
          <div className="min-w-[700px]">
            <table className="w-full border-collapse text-sm">
              <tbody>
                {attributes.map((attr, idx) => (
                  <tr key={attr.key} className={idx % 2 === 0 ? 'bg-white' : 'bg-neutral-50 rounded-lg'}>
                    <td className="w-40 border-b border-r py-4 pr-4 font-bold text-neutral-600 align-middle">
                      {attr.label}
                    </td>
                    {selectedProducts.map((p: any) => {
                      const activeVariants = p.variants?.filter((v: any) => v.isActive) ?? [];
                      const cheapest = activeVariants.reduce((min: any, v: any) => (!min || v.sellingPrice < min.sellingPrice) ? v : min, undefined as any);
                      const primaryImage = cheapest?.images?.find((img: any) => img.isPrimary)?.imageUrl ?? cheapest?.images?.[0]?.imageUrl;
                      const colors = Array.from(new Set(activeVariants.map((v: any) => v.color))).filter(Boolean);

                      return (
                        <td key={p.id} className="w-64 border-b px-4 py-4 align-top text-center relative group">
                          {attr.key === 'image' && (
                            <div className="flex flex-col items-center">
                              <button
                                onClick={() => {
                                  toggleProduct(p);
                                  if (selectedProducts.length <= 2) {
                                    setModalOpen(false); // Close if removing makes it < 2
                                  }
                                }}
                                className="absolute top-2 right-2 rounded-full bg-neutral-200 p-1 text-neutral-600 opacity-0 group-hover:opacity-100 hover:bg-error hover:text-white transition-all shadow-sm"
                                title="Remove"
                              >
                                <X className="h-3 w-3" />
                              </button>
                              {primaryImage ? (
                                <img src={primaryImage} alt={p.productName} className="h-32 object-contain hover:scale-105 transition-transform" />
                              ) : (
                                <div className="h-32 w-full rounded bg-neutral-100 flex items-center justify-center text-neutral-400">No Image</div>
                              )}
                            </div>
                          )}
                          {attr.key === 'productName' && <span className="font-bold text-neutral-900 block mt-2 text-base">{p.productName}</span>}
                          {attr.key === 'price' && <span className="font-bold text-primary text-base">{cheapest ? formatCurrencyINR(cheapest.sellingPrice) : 'N/A'}</span>}
                          {attr.key === 'gender' && <span className="text-neutral-700 capitalize">{p.gender}</span>}
                          {attr.key === 'frameShape' && <span className="text-neutral-700 capitalize">{p.frameShape}</span>}
                          {attr.key === 'colors' && (
                            <div className="flex flex-wrap justify-center gap-1.5 mt-1">
                              {colors.length > 0 ? colors.map((c: any) => (
                                <span key={c as React.Key} className="rounded-full border bg-white px-2.5 py-0.5 text-xs font-medium text-neutral-700 capitalize shadow-sm">
                                  {c as React.ReactNode}
                                </span>
                              )) : <span className="text-neutral-400 text-xs">N/A</span>}
                            </div>
                          )}
                        </td>
                      );
                    })}
                    {/* Empty columns if less than 4 selected */}
                    {Array.from({ length: 4 - selectedProducts.length }).map((_, i) => (
                      <td key={`empty-${i}`} className="w-64 border-b px-4 py-4 align-middle text-center bg-neutral-50/50">
                        {attr.key === 'image' && (
                          <div className="flex flex-col items-center justify-center h-full text-neutral-300">
                            <span className="text-sm">Add Frame</span>
                          </div>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
