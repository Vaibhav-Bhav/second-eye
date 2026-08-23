import { Link } from 'react-router';
import { Plus } from 'lucide-react';

export default function Compare() {
  const compareItems: any[] = []; // Up to 4 items

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 lg:px-8 bg-cream-light min-h-[70vh]">
      <h1 className="font-display text-3xl font-bold text-primary mb-8">Compare Frames</h1>

      {compareItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-cream-border bg-cream-surface py-20 px-4 text-center shadow-sm">
          <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-primary/5">
            <Plus className="h-8 w-8 text-primary" />
          </div>
          <h2 className="text-xl font-bold text-neutral-900 mb-2">No frames to compare</h2>
          <p className="text-sm text-neutral-600 mb-8 max-w-md">
            Browse our catalog and click the "Compare" button on up to 4 frames to see them side-by-side.
          </p>
          <Link to="/products" className="btn-primary px-8">BROWSE FRAMES</Link>
        </div>
      ) : (
        <div className="overflow-x-auto">
          {/* Comparison table will go here */}
        </div>
      )}
    </div>
  );
}