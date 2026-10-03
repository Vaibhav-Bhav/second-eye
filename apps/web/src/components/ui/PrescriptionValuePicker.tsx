import { X } from 'lucide-react';
import { useMemo } from 'react';

export interface PrescriptionValuePickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (value: string) => void;
  title: string;
  type: 'sph_cyl' | 'axis' | 'add';
}

export function PrescriptionValuePicker({ isOpen, onClose, onSelect, title, type }: PrescriptionValuePickerProps) {
  const { positiveValues, negativeValues, axisValues, addValues } = useMemo(() => {
    const pos = [];
    const neg = [];
    for (let i = 0; i <= 14.00; i += 0.25) {
      pos.push(i === 0 ? '+0.00' : `+${i.toFixed(2)}`);
      neg.push(i === 0 ? '0.00' : `-${i.toFixed(2)}`);
    }

    const axis = [];
    for (let i = 1; i <= 180; i++) {
      axis.push(i.toString());
    }

    const add = [];
    for (let i = 0.75; i <= 3.50; i += 0.25) {
      add.push(`+${i.toFixed(2)}`);
    }

    return { positiveValues: pos, negativeValues: neg, axisValues: axis, addValues: add };
  }, []);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 backdrop-blur-sm sm:items-center p-4">
      <div className="w-full max-w-sm rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl overflow-hidden animate-in slide-in-from-bottom-10 sm:zoom-in-95 duration-200">
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 bg-gray-50">
          <h3 className="font-bold text-gray-900">{title}</h3>
          <button onClick={onClose} className="rounded-full p-2 text-gray-400 hover:bg-gray-200 hover:text-gray-700 transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 bg-white max-h-[60vh] overflow-hidden flex flex-col">
          {type === 'sph_cyl' ? (
            <div className="flex gap-4 h-full overflow-hidden">
              <div className="flex-1 flex flex-col h-full">
                <div className="text-center text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2 shrink-0">
                  (+) Positive
                </div>
                <div className="h-[250px] overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                  {positiveValues.map(val => (
                    <button key={`pos-${val}`} onClick={() => { onSelect(val); onClose(); }} className="w-full py-2.5 rounded-lg text-sm font-medium text-gray-700 hover:bg-primary/5 hover:text-primary transition-colors text-center">
                      {val}
                    </button>
                  ))}
                </div>
              </div>
              
              <div className="w-px bg-gray-200 shrink-0" />

              <div className="flex-1 flex flex-col h-full">
                <div className="text-center text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2 shrink-0">
                  (-) Negative
                </div>
                <div className="h-[250px] overflow-y-auto space-y-1 pl-1 custom-scrollbar">
                  {negativeValues.map(val => (
                    <button key={`neg-${val}`} onClick={() => { onSelect(val); onClose(); }} className="w-full py-2.5 rounded-lg text-sm font-medium text-gray-700 hover:bg-primary/5 hover:text-primary transition-colors text-center">
                      {val}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : type === 'add' ? (
            <div className="h-full flex flex-col">
              <div className="text-center text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2 shrink-0">
                ADD Values
              </div>
              <div className="h-[250px] overflow-y-auto grid grid-cols-2 gap-2 custom-scrollbar p-2">
                {addValues.map(val => (
                  <button key={`add-${val}`} onClick={() => { onSelect(val); onClose(); }} className="py-2.5 rounded-lg text-sm font-medium text-gray-700 hover:bg-primary/5 hover:text-primary transition-colors text-center border border-gray-100">
                    {val}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col">
              <div className="text-center text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2 shrink-0">
                Axis (1 to 180)
              </div>
              <div className="h-[250px] overflow-y-auto grid grid-cols-4 gap-2 custom-scrollbar p-2">
                {axisValues.map(val => (
                  <button key={`axis-${val}`} onClick={() => { onSelect(val); onClose(); }} className="py-2.5 rounded-lg text-sm font-medium text-gray-700 hover:bg-primary/5 hover:text-primary transition-colors text-center">
                    {val}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      
      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #E5E5E5; border-radius: 4px; }
      `}</style>
    </div>
  );
}
