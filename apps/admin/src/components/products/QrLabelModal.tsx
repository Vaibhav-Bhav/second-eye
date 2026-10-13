import React, { useState, useId } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';

export interface QrLabelItem {
  productId: string;
  productName: string;
  variantId: string;
  color: string;
  frameSize?: string;
  sku: string;
  sellingPrice?: number;
  mrp?: number;
  brandName?: string;
}

interface QrLabelModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: QrLabelItem[];
  defaultBaseUrl?: string;
}

export default function QrLabelModal({
  isOpen,
  onClose,
  items,
  defaultBaseUrl = 'https://secondeye.in',
}: QrLabelModalProps) {
  const [printMode, setPrintMode] = useState<'thermal' | 'sheet'>('thermal');
  const [copiesPerItem, setCopiesPerItem] = useState(1);
  const [baseUrl, setBaseUrl] = useState(defaultBaseUrl);
  const [selectedVariantIds, setSelectedVariantIds] = useState<Set<string>>(
    () => new Set(items.map((it) => it.variantId))
  );

  // Sync selected variants when items change
  React.useEffect(() => {
    setSelectedVariantIds(new Set(items.map((it) => it.variantId)));
  }, [items]);

  if (!isOpen || items.length === 0) return null;

  const activeItems = items.filter((it) => selectedVariantIds.has(it.variantId));

  // Expand for copies
  const expandedItems: QrLabelItem[] = [];
  for (const item of activeItems) {
    for (let i = 0; i < copiesPerItem; i++) {
      expandedItems.push(item);
    }
  }

  const toggleVariant = (variantId: string) => {
    const next = new Set(selectedVariantIds);
    if (next.has(variantId)) {
      next.delete(variantId);
    } else {
      next.add(variantId);
    }
    setSelectedVariantIds(next);
  };

  const selectAll = () => {
    setSelectedVariantIds(new Set(items.map((it) => it.variantId)));
  };

  const deselectAll = () => {
    setSelectedVariantIds(new Set());
  };

  const handlePrint = () => {
    window.print();
  };

  const modalContent = (
    <>
      {/* ── Screen Modal Backdrop & Dialog (Hidden on Print) ── */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm print:hidden">
        <div className="bg-white rounded-2xl shadow-2xl border border-neutral-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 bg-neutral-50/70">
            <div>
              <h3 className="text-lg font-bold text-neutral-900 font-display flex items-center gap-2">
                <span>🏷️</span> In-Store QR Code Label Generator
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Print physical eyewear frame tags (35mm × 35mm) with direct scan-to-variant deep links
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/60 rounded-lg transition-colors"
            >
              ✕
            </button>
          </div>

          {/* Controls Bar */}
          <div className="px-6 py-3.5 bg-neutral-100/60 border-b border-neutral-200 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {/* Print Mode */}
            <div>
              <label className="block font-semibold text-neutral-700 mb-1">Printer Target</label>
              <div className="flex rounded-lg border border-neutral-300 p-0.5 bg-white">
                <button
                  type="button"
                  onClick={() => setPrintMode('thermal')}
                  className={`flex-1 py-1.5 px-3 rounded-md font-medium transition-colors ${
                    printMode === 'thermal'
                      ? 'bg-neutral-900 text-white shadow-sm'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  Thermal Roll (35mm)
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode('sheet')}
                  className={`flex-1 py-1.5 px-3 rounded-md font-medium transition-colors ${
                    printMode === 'sheet'
                      ? 'bg-neutral-900 text-white shadow-sm'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  A4 Sticker Sheet
                </button>
              </div>
            </div>

            {/* Copies */}
            <div>
              <label className="block font-semibold text-neutral-700 mb-1">Copies per Variant</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={copiesPerItem}
                  onChange={(e) => setCopiesPerItem(Math.max(1, parseInt(e.target.value) || 1))}
                  className="input h-9 text-xs !w-20 text-center font-bold"
                />
                <span className="text-neutral-500 text-[11px]">
                  Total: <strong className="text-neutral-900">{expandedItems.length}</strong> labels
                </span>
              </div>
            </div>

            {/* Base Domain */}
            <div>
              <label className="block font-semibold text-neutral-700 mb-1">Destination Web Domain</label>
              <input
                type="text"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value.trim())}
                placeholder="https://secondeye.in"
                className="input h-9 text-xs font-mono"
              />
            </div>
          </div>

          {/* Body: Selection list & Live Preview */}
          <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
            {/* Left: Variants Checklist */}
            <div className="md:col-span-5 flex flex-col gap-2">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-neutral-800">
                  Select Variants ({activeItems.length}/{items.length})
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={selectAll}
                    className="text-[11px] font-semibold text-primary hover:underline"
                  >
                    All
                  </button>
                  <span className="text-neutral-300">|</span>
                  <button
                    type="button"
                    onClick={deselectAll}
                    className="text-[11px] font-semibold text-neutral-500 hover:underline"
                  >
                    None
                  </button>
                </div>
              </div>

              <div className="border border-neutral-200 rounded-xl divide-y divide-neutral-100 max-h-[340px] overflow-y-auto bg-neutral-50/30">
                {items.map((item) => {
                  const isChecked = selectedVariantIds.has(item.variantId);
                  return (
                    <label
                      key={item.variantId}
                      className={`flex items-start gap-2.5 p-2.5 cursor-pointer hover:bg-neutral-100/60 transition-colors ${
                        isChecked ? 'bg-primary/5' : ''
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleVariant(item.variantId)}
                        className="mt-0.5 rounded border-neutral-300 text-primary focus:ring-primary"
                      />
                      <div className="min-w-0 text-xs">
                        <p className="font-semibold text-neutral-900 truncate">{item.productName}</p>
                        <p className="text-[11px] text-neutral-500 flex items-center gap-1.5 mt-0.5">
                          <span className="font-medium text-neutral-700">{item.color}</span>
                          {item.frameSize && <span>• {item.frameSize}</span>}
                        </p>
                        <p className="text-[10px] text-neutral-400 font-mono mt-0.5">{item.sku}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Right: Live Preview */}
            <div className="md:col-span-7 flex flex-col items-center justify-center bg-neutral-100/50 rounded-2xl p-6 border border-dashed border-neutral-300">
              <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider mb-3">
                Live 35mm Tag Preview ({printMode === 'thermal' ? 'Continuous Thermal' : 'A4 Sheet'})
              </span>

              {activeItems.length > 0 ? (
                <div className="flex flex-wrap items-center justify-center gap-4 max-h-[320px] overflow-y-auto p-2">
                  {/* Render 1-4 preview labels */}
                  {activeItems.slice(0, 4).map((item) => (
                    <LabelCard key={item.variantId} item={item} baseUrl={baseUrl} />
                  ))}
                  {activeItems.length > 4 && (
                    <div className="w-full text-center text-xs text-neutral-500 pt-2 font-medium">
                      + {activeItems.length - 4} more variants selected for printing
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-8 text-neutral-400 text-xs">
                  Please select at least one variant to preview and print.
                </div>
              )}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="px-6 py-4 border-t border-neutral-200 bg-white flex items-center justify-between">
            <div className="text-xs text-neutral-600">
              {printMode === 'thermal' ? (
                <span>🖨️ Set paper size to <strong>35mm × 35mm</strong> in printer dialog</span>
              ) : (
                <span>📄 Prints on standard <strong>A4 sticker sheets</strong> (4 columns)</span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button type="button" onClick={onClose} className="btn-secondary text-xs">
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePrint}
                disabled={expandedItems.length === 0}
                className="btn-primary text-xs !bg-emerald-700 hover:!bg-emerald-800 text-white shadow-sm flex items-center gap-1.5"
              >
                <span>🖨️</span>
                <span>Print {expandedItems.length} Labels Now</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Print Container (Visible ONLY on window.print()) ── */}
      <div id="qr-print-portal" className="hidden print:block">
        <style dangerouslySetInnerHTML={{ __html: printStyles(printMode) }} />
        <div className={printMode === 'thermal' ? 'thermal-print-container' : 'a4-sheet-container'}>
          {expandedItems.map((item, idx) => (
            <div
              key={`${item.variantId}-${idx}`}
              className={printMode === 'thermal' ? 'thermal-tag-wrapper' : 'sheet-tag-wrapper'}
            >
              <LabelCard item={item} baseUrl={baseUrl} isPrint />
            </div>
          ))}
        </div>
      </div>
    </>
  );

  return createPortal(modalContent, document.body);
}

/**
 * Individual Eyewear QR Label Tag (Square layout 35mm × 35mm)
 */
function LabelCard({
  item,
  baseUrl,
  isPrint = false,
}: {
  item: QrLabelItem;
  baseUrl: string;
  isPrint?: boolean;
}) {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const variantParam = item.variantId || item.sku;
  const qrUrl = variantParam
    ? `${cleanBase}/products/${item.productId}?variant=${encodeURIComponent(variantParam)}`
    : `${cleanBase}/products/${item.productId}`;

  // Dynamic brand name detection
  const brandRaw = (item.brandName || '').trim();
  const isSpecsAir =
    brandRaw.toLowerCase().includes('specs air') ||
    brandRaw.toLowerCase().includes('specsair') ||
    item.productName.toLowerCase().includes('specs air') ||
    item.sku.toLowerCase().startsWith('sa-');

  const displayBrand = isSpecsAir
    ? 'SPECS AIR'
    : brandRaw
    ? brandRaw.toUpperCase()
    : 'SECONDEYE';

  // Highlighted price badge: ₹999 for Specs Air, ₹1,999 for SecondEye / default
  const displayPrice = isSpecsAir ? '₹999' : '₹1,999';

  return (
    <div
      className={`label-tag-box bg-white text-black flex flex-col items-center justify-between select-none ${
        isPrint
          ? 'print-box'
          : 'w-[145px] h-[160px] p-2 rounded-xl shadow-md border border-neutral-300 relative transition-transform hover:scale-105'
      }`}
      style={
        isPrint
          ? {
              width: '35mm',
              height: '35mm',
              padding: '1mm 1.2mm',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              alignItems: 'center',
              backgroundColor: '#ffffff',
              color: '#000000',
              overflow: 'hidden',
            }
          : undefined
      }
    >
      {/* Top Header - Dynamic Brand Name */}
      <div className="w-full text-center leading-none pt-0.5">
        <span
          className="font-extrabold uppercase tracking-wider block text-black truncate"
          style={{ fontSize: isPrint ? '6.8pt' : '8.8px', letterSpacing: '0.06em' }}
        >
          {displayBrand}
        </span>
      </div>

      {/* Center QR Vector */}
      <div className="flex items-center justify-center my-auto">
        <QRCodeSVG
          value={qrUrl}
          size={isPrint ? 62 : 62}
          level="M"
          includeMargin={false}
          fgColor="#000000"
          bgColor="#ffffff"
        />
      </div>

      {/* Bottom Details (Retail Tag Info & High-Contrast Price Badge) */}
      <div className="w-full text-center leading-tight flex flex-col items-center justify-end pb-0.5">
        {/* Product Name */}
        <p
          className="font-bold text-black uppercase truncate w-full"
          style={{ fontSize: isPrint ? '5.2pt' : '7.6px', maxHeight: '1.2em' }}
          title={item.productName}
        >
          {item.productName}
        </p>

        {/* Color & Size */}
        <p
          className="font-semibold text-black truncate w-full"
          style={{ fontSize: isPrint ? '4.6pt' : '6.8px' }}
        >
          {item.color} {item.frameSize ? `• ${item.frameSize}` : ''}
        </p>

        {/* SKU */}
        <p
          className="font-mono font-bold text-black tracking-tight truncate w-full"
          style={{ fontSize: isPrint ? '4.6pt' : '6.8px' }}
        >
          {item.sku}
        </p>

        {/* High-Contrast Bold Price Badge */}
        <div className="w-full mt-0.5 flex items-center justify-center">
          <span
            className="font-black tracking-wide inline-block text-center rounded"
            style={{
              fontSize: isPrint ? '6.2pt' : '8.2px',
              lineHeight: 1.1,
              padding: isPrint ? '0.3mm 1.5mm' : '1px 5px',
              backgroundColor: '#000000',
              color: '#ffffff',
              fontWeight: 900,
              border: '1px solid #000000',
              WebkitPrintColorAdjust: 'exact',
              printColorAdjust: 'exact',
            }}
          >
            {displayPrice}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * CSS Print Styles for Continuous Thermal Label Rolls & A4 Sheets
 */
function printStyles(mode: 'thermal' | 'sheet'): string {
  if (mode === 'thermal') {
    return `
      @media print {
        @page {
          size: 35mm 35mm;
          margin: 0;
        }
        html, body {
          width: 35mm !important;
          margin: 0 !important;
          padding: 0 !important;
          background: #ffffff !important;
          color: #000000 !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        body > *:not(#qr-print-portal) {
          display: none !important;
        }
        #qr-print-portal {
          display: block !important;
          margin: 0 !important;
          padding: 0 !important;
          width: 35mm !important;
        }
        .thermal-print-container {
          margin: 0 !important;
          padding: 0 !important;
          width: 35mm !important;
        }
        .thermal-tag-wrapper {
          width: 35mm !important;
          height: 35mm !important;
          page-break-after: always !important;
          break-after: page !important;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          margin: 0 !important;
          padding: 0 !important;
          box-sizing: border-box !important;
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
        }
      }
    `;
  }

  return `
    @media print {
      @page {
        size: A4 portrait;
        margin: 8mm 6mm;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #000000 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      body > *:not(#qr-print-portal) {
        display: none !important;
      }
      #qr-print-portal {
        display: block !important;
        width: 100% !important;
        margin: 0 auto !important;
        padding: 0 !important;
      }
      .a4-sheet-container {
        display: grid !important;
        grid-template-columns: repeat(4, 35mm) !important;
        gap: 6mm 8mm !important;
        justify-content: center !important;
        page-break-inside: auto !important;
      }
      .sheet-tag-wrapper {
        width: 35mm !important;
        height: 35mm !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
        border: 1px dashed #cccccc !important;
        box-sizing: border-box !important;
      }
    }
  `;
}
