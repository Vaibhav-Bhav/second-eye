import { X } from 'lucide-react';
import { useMemo } from 'react';

interface PrescriptionValuePickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (value: string) => void;
  title: string;
  type: 'sph_cyl' | 'axis';
}

export function PrescriptionValuePicker({ isOpen, onClose, onSelect, title, type }: PrescriptionValuePickerProps) {
  const { positiveValues, negativeValues, axisValues } = useMemo(() => {
    const pos = [];
    const neg = [];
    for (let i = 0; i <= 10.00; i += 0.25) {
      pos.push(i === 0 ? '+0.00' : `+${i.toFixed(2)}`);
      neg.push(i === 0 ? '0.00' : `-${i.toFixed(2)}`);
    }

    const axis = [];
    for (let i = 0; i <= 180; i++) {
      axis.push(i.toString());
    }

    return { positiveValues: pos, negativeValues: neg, axisValues: axis };
  }, []);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 backdrop-blur-sm sm:items-center p-4">
      <div 
        className="w-full max-w-sm rounded-t-2xl sm:rounded-2xl bg-cream-surface shadow-2xl overflow-hidden animate-in slide-in-from-bottom-10 sm:zoom-in-95 duration-200"
      >
        <div className="flex items-center justify-between border-b border-cream-border px-6 py-4 bg-cream-light">
          <h3 className="font-bold text-neutral-900">{title}</h3>
          <button 
            onClick={onClose} 
            className="rounded-full p-2 text-neutral-400 hover:bg-cream-hover hover:text-neutral-700 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 bg-cream-surface max-h-[50vh] overflow-hidden flex flex-col">
          {type === 'sph_cyl' ? (
            <div className="flex gap-4 h-full overflow-hidden">
              {/* Positive Column */}
              <div className="flex-1 flex flex-col h-full">
                <div className="text-center text-[10px] font-bold text-neutral-500 uppercase tracking-wider mb-2 shrink-0">
                  (+) Positive
                </div>
                <div className="flex-1 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                  {positiveValues.map(val => (
                    <button
                      key={`pos-${val}`}
                      onClick={() => { onSelect(val); onClose(); }}
                      className="w-full py-2.5 rounded-lg text-sm font-medium text-neutral-700 hover:bg-primary/5 hover:text-primary transition-colors text-center"
                    >
                      {val}
                    </button>
                  ))}
                </div>
              </div>
              
              <div className="w-px bg-cream-border shrink-0" />

              {/* Negative Column */}
              <div className="flex-1 flex flex-col h-full">
                <div className="text-center text-[10px] font-bold text-neutral-500 uppercase tracking-wider mb-2 shrink-0">
                  (-) Negative
                </div>
                <div className="flex-1 overflow-y-auto space-y-1 pl-1 custom-scrollbar">
                  {negativeValues.map(val => (
                    <button
                      key={`neg-${val}`}
                      onClick={() => { onSelect(val); onClose(); }}
                      className="w-full py-2.5 rounded-lg text-sm font-medium text-neutral-700 hover:bg-primary/5 hover:text-primary transition-colors text-center"
                    >
                      {val}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col">
              <div className="text-center text-[10px] font-bold text-neutral-500 uppercase tracking-wider mb-2 shrink-0">
                Axis (0 to 180)
              </div>
              <div className="flex-1 overflow-y-auto grid grid-cols-4 gap-1 custom-scrollbar">
                {axisValues.map(val => (
                  <button
                    key={`axis-${val}`}
                    onClick={() => { onSelect(val); onClose(); }}
                    className="py-2.5 rounded-lg text-sm font-medium text-neutral-700 hover:bg-primary/5 hover:text-primary transition-colors text-center"
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      
      {/* Small inline style for the specific scrollbar in this modal to keep it clean */}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #E5E5E5; border-radius: 4px; }
      `}</style>
    </div>
  );
}
