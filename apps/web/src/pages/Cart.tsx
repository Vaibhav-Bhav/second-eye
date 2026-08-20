import { Link, useNavigate } from 'react-router';
import { Trash2, Minus, Plus, ArrowRight, ShoppingBag } from 'lucide-react';
import { useCart } from '../contexts/CartContext';
import { useAuth } from '../contexts/AuthContext';
import { formatCurrencyINR } from '@secondeye/utils';

export default function Cart() {
  const navigate = useNavigate();
  const { user } = useAuth();
  // Assuming your CartContext provides these. Adjust names if necessary.
  const { items = [], updateQuantity, removeItem, itemCount = 0 } = useCart();

  // Calculate Subtotal (Pre-tax)
  const subtotal = items.reduce(
    (total, item) => {
      const price = item.variant?.sellingPrice ?? (item as any).sellingPrice ?? 0;
      const lensPrice = item.lensOption?.additionalPrice ?? 0;
      return total + (price + lensPrice) * (item.quantity || 1);
    },
    0
  );

  // Mock GST calculation (e.g., 18% standard for eyewear)
  const estimatedGst = subtotal * 0.18;
  const grandTotal = subtotal + estimatedGst;

  const handleCheckout = () => {
    if (!user) {
      // PRD requires login for checkout
      navigate('/login?redirect=/checkout');
    } else {
      navigate('/checkout');
    }
  };

  if (itemCount === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-primary/5">
          <ShoppingBag className="h-12 w-12 text-primary" />
        </div>
        <h1 className="font-display text-3xl font-bold text-primary mb-4">Your cart is empty</h1>
        <p className="text-neutral-600 mb-8">
          Looks like you haven't added anything to your cart yet.
        </p>
        <Link
          to="/products"
          className="inline-block rounded-md bg-primary px-8 py-3.5 text-sm font-bold text-white transition-colors hover:bg-primary-hover"
        >
          CONTINUE SHOPPING
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 lg:px-8">
      <h1 className="font-display text-3xl font-bold text-primary mb-8">Shopping Cart</h1>

      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        {/* Left Column: Cart Items */}
        <div className="flex-1 space-y-4">
          <div className="rounded-2xl border border-neutral-300/60 bg-white p-4 sm:p-6">
            <h2 className="text-lg font-bold text-neutral-900 mb-6 border-b border-neutral-300/40 pb-4">
              Items ({itemCount})
            </h2>
            
            <div className="space-y-6">
              {items.map((item) => {
                const primaryImage = item.variant?.imageUrl || (item as any).imageUrl;
                const qty = item.quantity || 1;
                const price = item.variant?.sellingPrice ?? (item as any).sellingPrice ?? 0;
                const mrp = item.variant?.mrp ?? (item as any).mrp ?? 0;
                const productName = item.variant?.productName || (item as any).productName || 'Unknown Product';
                const color = item.variant?.color || (item as any).color || 'Unknown Color';

                return (
                  <div key={item.variantId} className="flex flex-col sm:flex-row gap-6 border-b border-neutral-300/40 pb-6 last:border-0 last:pb-0">
                    {/* Item Image */}
                    <Link to={`/products/${item.variant?.productId || ''}`} className="h-32 w-40 shrink-0 rounded-xl bg-surface border border-neutral-300/40 p-2">
                      {primaryImage ? (
                        <img src={primaryImage} alt="Product" className="h-full w-full object-contain" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-neutral-500">No Image</div>
                      )}
                    </Link>

                    {/* Item Details */}
                    <div className="flex flex-1 flex-col justify-between">
                      <div className="flex justify-between items-start gap-4">
                        <div>
                          <Link to={`/products/${item.variant?.productId || ''}`} className="font-display text-lg font-bold text-primary hover:underline">
                            {productName}
                          </Link>
                          <p className="mt-1 text-sm text-neutral-600">Color: {color}</p>
                          {item.lensOption && (
                            <p className="mt-0.5 text-sm text-neutral-600">Lens: {item.lensOption.lensName}</p>
                          )}
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-bold text-neutral-900">
                            {formatCurrencyINR(price)}
                          </p>
                          {mrp > price && (
                            <p className="text-xs text-neutral-500 line-through mt-1">
                              {formatCurrencyINR(mrp)}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="mt-4 flex items-center justify-between">
                        <div className="flex items-center gap-3 rounded-lg border border-neutral-300/60 bg-surface p-1">
                          <button
                            onClick={() => updateQuantity(item.variantId, Math.max(1, qty - 1))}
                            className="rounded p-1 text-neutral-600 hover:bg-white hover:text-primary transition-colors"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <span className="w-6 text-center text-sm font-semibold">{qty}</span>
                          <button
                            onClick={() => updateQuantity(item.variantId, qty + 1)}
                            className="rounded p-1 text-neutral-600 hover:bg-white hover:text-primary transition-colors"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>

                        <button
                          onClick={() => removeItem(item.variantId)}
                          className="flex items-center gap-1.5 text-sm font-medium text-neutral-500 hover:text-error transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Order Summary */}
        <div className="w-full lg:w-[400px] shrink-0">
          <div className="rounded-2xl border border-neutral-300/60 bg-white p-6 sticky top-28">
            <h2 className="text-lg font-bold text-neutral-900 mb-6">Bill Details</h2>
            
            <div className="space-y-4 text-sm">
              <div className="flex justify-between text-neutral-600">
                <span>Subtotal (Pre-tax)</span>
                <span className="font-medium text-neutral-900">{formatCurrencyINR(subtotal)}</span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>Estimated GST (18%)</span>
                <span className="font-medium text-neutral-900">{formatCurrencyINR(estimatedGst)}</span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>Delivery Charges</span>
                <span className="font-medium text-success">Free</span>
              </div>

              <div className="my-4 border-t border-neutral-300/40" />

              <div className="flex justify-between items-center">
                <span className="font-bold text-neutral-900">Total Amount</span>
                <span className="text-xl font-bold text-primary">{formatCurrencyINR(grandTotal)}</span>
              </div>
            </div>

            <button
              onClick={handleCheckout}
              className="mt-8 flex w-full items-center justify-center gap-2 rounded-md bg-primary py-4 text-sm font-bold text-white transition-colors hover:bg-primary-hover"
            >
              PROCEED TO CHECKOUT
              <ArrowRight className="h-4 w-4" />
            </button>

            {!user && (
              <p className="mt-4 text-center text-xs text-neutral-500">
                You will be asked to sign in or register before checking out.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}