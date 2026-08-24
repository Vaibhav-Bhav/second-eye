import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Trash2, Minus, Plus, ArrowRight, ShoppingBag, Edit2 } from 'lucide-react';
import { useCart } from '../contexts/CartContext';
import { useAuth } from '../contexts/AuthContext';
import { formatCurrencyINR } from '@secondeye/utils';
import LensConfigurator from '../components/product/LensConfigurator';

export default function Cart() {
  const navigate = useNavigate();
  const { user } = useAuth();
  // Assuming your CartContext provides these. Adjust names if necessary.
  const { items = [], updateQuantity, removeItem, itemCount = 0 } = useCart();
  const [editingItem, setEditingItem] = useState<any | null>(null);

  // Calculate Subtotal (Pre-tax)
  const subtotal = items.reduce(
    (total, item) => {
      const price = item.variant?.sellingPrice ?? (item as any).sellingPrice ?? 0;
      const lensPrice = item.lensOption?.additionalPrice ?? 0;
      const lensPkgPrice = item.lensPackage?.price ?? 0;
      return total + (price + lensPrice + lensPkgPrice) * (item.quantity || 1);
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
        <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-[#3B062C]/5">
          <ShoppingBag className="h-12 w-12 text-[#3B062C]" />
        </div>
        <h1 className="font-display text-3xl font-bold text-[#3B062C] mb-4">Your cart is empty</h1>
        <p className="text-[#3A4A52]/70 mb-8">
          Looks like you haven't added anything to your cart yet.
        </p>
        <Link
          to="/products"
          className="inline-block rounded-md bg-[#D4AF37] px-8 py-3.5 text-sm font-bold text-[#3B062C] transition-colors hover:bg-[#B8962A]"
        >
          CONTINUE SHOPPING
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-[#F5F2E8] min-h-screen">
    <div className="mx-auto max-w-[1440px] px-4 py-8 lg:px-8">
      <h1 className="font-display text-3xl font-bold text-[#3B062C] mb-8">Shopping Cart</h1>

      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        {/* Left Column: Cart Items */}
        <div className="flex-1 space-y-4">
          <div className="rounded-2xl border border-[#3A4A52]/20 bg-[#F5F2E8] p-4 sm:p-6">
            <h2 className="text-lg font-bold text-[#3A4A52] mb-6 border-b border-[#3A4A52]/15 pb-4">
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
                
                const lensPrice = item.lensOption?.additionalPrice ?? 0;
                const lensPkgPrice = item.lensPackage?.price ?? 0;
                const totalUpgradeCost = lensPrice + lensPkgPrice;
                const itemTotal = price + totalUpgradeCost;

                return (
                  <div key={item.id} className="flex flex-col sm:flex-row gap-6 border-b border-[#3A4A52]/15 pb-6 last:border-0 last:pb-0">
                    {/* Item Image */}
                    <Link to={`/products/${item.variant?.productId || ''}`} className="h-32 w-40 shrink-0 rounded-xl bg-[#F5F2E8] border border-[#3A4A52]/20 p-2">
                      {primaryImage ? (
                        <img src={primaryImage} alt="Product" className="h-full w-full object-contain" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-[#3A4A52]/50">No Image</div>
                      )}
                    </Link>

                    {/* Item Details */}
                    <div className="flex flex-1 flex-col justify-between">
                      <div className="flex justify-between items-start gap-4">
                        <div>
                          <Link to={`/products/${item.variant?.productId || ''}`} className="font-display text-lg font-bold text-[#3B062C] hover:underline">
                            {productName}
                          </Link>
                          <p className="mt-1 text-sm text-neutral-600">Color: {color}</p>
                          {item.lensOption && (
                            <div className="mt-1 space-y-0.5">
                              <p className="text-sm text-neutral-600">Lens: {item.lensOption.lensName}</p>
                              {item.lensPackage && item.lensPackage.price > 0 && (
                                <p className="text-sm text-neutral-600">Package: {item.lensPackage.name}</p>
                              )}
                              <p className="text-xs font-medium text-neutral-500 mt-1">
                                Frame: {formatCurrencyINR(price)} {totalUpgradeCost > 0 && `| Lens Upgrade: ${formatCurrencyINR(totalUpgradeCost)}`}
                              </p>
                            </div>
                          )}
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-bold text-[#3A4A52]">
                            {formatCurrencyINR(itemTotal)}
                          </p>
                          {mrp > price && (
                            <p className="text-xs text-neutral-500 line-through mt-1">
                              {formatCurrencyINR(mrp + totalUpgradeCost)}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="mt-4 flex items-center justify-between">
                        <div className="flex items-center gap-3 rounded-lg border border-[#3A4A52]/20 bg-[#EDE9DB] p-1">
                          <button
                            onClick={() => updateQuantity(item.id, Math.max(1, qty - 1))}
                            className="rounded p-1 text-[#3A4A52] hover:bg-[#EAE6D6] hover:text-[#3B062C] transition-colors"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <span className="w-6 text-center text-sm font-semibold text-[#3A4A52]">{qty}</span>
                          <button
                            onClick={() => updateQuantity(item.id, qty + 1)}
                            className="rounded p-1 text-[#3A4A52] hover:bg-[#EAE6D6] hover:text-[#3B062C] transition-colors"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="flex items-center gap-4">
                          <button
                            onClick={() => setEditingItem(item)}
                            className="flex items-center gap-1.5 text-sm font-medium text-neutral-500 hover:text-primary transition-colors"
                          >
                            <Edit2 className="h-4 w-4" />
                            Edit
                          </button>
                          <button
                            onClick={() => removeItem(item.id)}
                            className="flex items-center gap-1.5 text-sm font-medium text-[#3A4A52]/60 hover:text-error transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                            Remove
                          </button>
                        </div>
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
          <div className="rounded-2xl border border-[#3A4A52]/20 bg-[#F5F2E8] p-6 sticky top-28">
            <h2 className="text-lg font-bold text-[#3A4A52] mb-6">Bill Details</h2>
            
            <div className="space-y-4 text-sm">
              <div className="flex justify-between text-[#3A4A52]/70">
                <span>Subtotal (Pre-tax)</span>
                <span className="font-medium text-[#3A4A52]">{formatCurrencyINR(subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#3A4A52]/70">
                <span>Estimated GST (18%)</span>
                <span className="font-medium text-[#3A4A52]">{formatCurrencyINR(estimatedGst)}</span>
              </div>
              <div className="flex justify-between text-[#3A4A52]/70">
                <span>Delivery Charges</span>
                <span className="font-medium text-success">Free</span>
              </div>

              <div className="my-4 border-t border-[#3A4A52]/15" />

              <div className="flex justify-between items-center">
                <span className="font-bold text-[#3A4A52]">Total Amount</span>
                <span className="text-xl font-bold text-[#3B062C]">{formatCurrencyINR(grandTotal)}</span>
              </div>
            </div>

            <button
              onClick={handleCheckout}
              className="mt-8 flex w-full items-center justify-center gap-2 rounded-md bg-[#3B062C] py-4 text-sm font-bold text-[#F5F2E8] transition-colors hover:bg-[#2D0421]"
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

      {editingItem && (
        <LensConfigurator
          isOpen={true}
          onClose={() => setEditingItem(null)}
          variant={editingItem.variant as any}
          product={{
            id: editingItem.variant.productId,
            productName: editingItem.variant.productName,
          } as any}
          primaryImage={editingItem.variant.imageUrl}
          editCartItemId={editingItem.id}
          initialLensTypeId={editingItem.lensTypeId}
          initialLensPackageId={editingItem.lensPackageId}
          initialPrescription={editingItem.prescription}
        />
      )}
    </div>
  );
}