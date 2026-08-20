import { Link } from 'react-router';
import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function Wishlist() {
  const { user } = useAuth();
  // Mock wishlist data for UI building
  const wishlistItems: any[] = []; 

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <Heart className="mx-auto mb-4 h-16 w-16 text-neutral-300" />
        <h1 className="font-display text-2xl font-bold text-primary mb-2">Sign in to view Wishlist</h1>
        <p className="text-neutral-600 mb-6">Save your favorite frames to view them later.</p>
        <Link to="/login?redirect=/wishlist" className="btn-primary px-8">SIGN IN</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 lg:px-8 bg-surface min-h-[70vh]">
      <h1 className="font-display text-3xl font-bold text-primary mb-8">My Wishlist</h1>

      {wishlistItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-neutral-300/60 bg-white py-20 px-4 text-center shadow-sm">
          <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-primary/5">
            <Heart className="h-10 w-10 text-primary" />
          </div>
          <h2 className="text-xl font-bold text-neutral-900 mb-2">Your wishlist is empty</h2>
          <p className="text-sm text-neutral-600 mb-8 max-w-md">
            Found something you like? Tap the heart icon next to the item to add it to your wishlist.
          </p>
          <Link to="/products" className="btn-primary px-8">CONTINUE SHOPPING</Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
          {/* Map over wishlist items here using ProductCard */}
        </div>
      )}
    </div>
  );
}