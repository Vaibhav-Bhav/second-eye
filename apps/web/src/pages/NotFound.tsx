import { Link } from 'react-router';

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center bg-surface px-4 text-center">
      <h1 className="font-display text-9xl font-bold text-primary/10">404</h1>
      <h2 className="mt-4 font-display text-3xl font-bold text-primary">Page Not Found</h2>
      <p className="mt-4 max-w-md text-neutral-600">
        We couldn't find the page you were looking for. It might have been moved, deleted, or never existed in the first place.
      </p>
      <div className="mt-8 flex gap-4">
        <Link to="/" className="btn-primary px-8 py-3.5">
          GO HOME
        </Link>
        <Link to="/products" className="rounded-md border border-neutral-300 bg-white px-8 py-3.5 text-sm font-bold text-primary hover:bg-neutral-50 transition-colors">
          SHOP ALL
        </Link>
      </div>
    </div>
  );
}