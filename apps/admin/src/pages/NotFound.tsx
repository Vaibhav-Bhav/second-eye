import { Link } from 'react-router';

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary text-2xl font-bold font-display mb-4">
        404
      </div>
      <h2 className="text-2xl font-bold text-neutral-900 font-display">Page Not Found</h2>
      <p className="mt-2 text-sm text-neutral-600 max-w-sm">
        The page you are looking for doesn't exist or has been moved.
      </p>
      <Link to="/" className="btn-primary mt-6">
        Back to Dashboard
      </Link>
    </div>
  );
}
