import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { X } from 'lucide-react';

interface ShapeSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  category: string;
  gender: string;
}

const SHAPES = [
  { id: 'Square', name: 'Square', icon: '■' },
  { id: 'Rectangle', name: 'Rectangle', icon: '▬' },
  { id: 'Aviator', name: 'Aviator', icon: '🥽' },
  { id: 'Geometric', name: 'Geometric', icon: '⬟' },
];

export default function ShapeSelectionModal({ isOpen, onClose, category, gender }: ShapeSelectionModalProps) {
  const navigate = useNavigate();
  const [isRendered, setIsRendered] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setIsRendered(true);
    } else {
      const timer = setTimeout(() => setIsRendered(false), 300); // match transition duration
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  if (!isRendered) return null;

  const handleSelectShape = (shape: string) => {
    onClose();
    navigate(`/products?category=${encodeURIComponent(category)}&gender=${encodeURIComponent(gender)}&frameShape=${encodeURIComponent(shape)}`);
  };

  const handleViewAll = () => {
    onClose();
    navigate(`/products?category=${encodeURIComponent(category)}&gender=${encodeURIComponent(gender)}`);
  };

  return (
    <>
      {/* Backdrop */}
      <div 
        className={`fixed inset-0 z-50 bg-black/50 transition-opacity duration-300 ${isOpen ? 'opacity-100' : 'opacity-0'}`} 
        onClick={onClose}
      />
      
      {/* Bottom Sheet */}
      <div 
        className={`fixed bottom-0 left-0 right-0 z-50 rounded-t-3xl bg-[#F5F2E8] shadow-2xl transition-transform duration-300 ease-in-out lg:left-1/2 lg:-translate-x-1/2 lg:max-w-lg ${isOpen ? 'translate-y-0' : 'translate-y-full'}`}
      >
        <div className="flex items-center justify-between border-b border-[#3A4A52]/10 px-6 py-4">
          <h3 className="font-display text-xl font-bold text-[#3A4A52]">
            {gender} {category}
          </h3>
          <button onClick={onClose} className="rounded-full p-2 text-[#3A4A52]/60 hover:bg-[#3A4A52]/10 transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          <p className="mb-4 text-sm font-medium text-[#3A4A52]/80">Select a shape to continue</p>
          
          <div className="grid grid-cols-2 gap-4 mb-6">
            {SHAPES.map((shape) => (
              <button
                key={shape.id}
                onClick={() => handleSelectShape(shape.id)}
                className="group flex flex-col items-center justify-center rounded-2xl border-2 border-[#3A4A52]/10 bg-white p-6 transition-all hover:border-[#3B062C] hover:shadow-md"
              >
                <span className="text-3xl mb-3 text-[#3A4A52]/50 group-hover:text-[#3B062C] transition-colors">{shape.icon}</span>
                <span className="text-sm font-bold text-[#3A4A52] group-hover:text-[#3B062C]">{shape.name}</span>
              </button>
            ))}
          </div>

          <button 
            onClick={handleViewAll}
            className="w-full rounded-full border border-[#3A4A52]/20 bg-transparent py-4 text-sm font-bold text-[#3A4A52] transition-colors hover:bg-[#3A4A52]/5 hover:border-[#3A4A52]/40"
          >
            VIEW ALL SHAPES
          </button>
        </div>
      </div>
    </>
  );
}
