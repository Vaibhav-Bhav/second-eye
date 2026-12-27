import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Trash2, Minus, Plus, ArrowRight, ShoppingBag, Edit2 } from 'lucide-react';
import { useCart } from '../contexts/CartContext';
import { useAuth } from '../contexts/AuthContext';
import { formatCurrencyINR, getOrderTaxDetails } from '@secondeye/utils';
import LensConfigurator from '../components/product/LensConfigurator';

export default function Cart() {
  const navigate = useNavigate();
  const { user } = useAuth();

  // Pull the pre-calculated totals directly from our updated context!
  const { items = [], updateQuantity, removeItem, itemCount = 0, inclusiveTotal, baseTotal, gstAmount } = useCart();
  const [editingItem, setEditingItem] = useState<any | null>(null);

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
        <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-[#3D0324]/5">
          <ShoppingBag className="h-12 w-12 text-[#3D0324]" />
        </div>
        <h1 className="font-display text-3xl font-bold text-[#3D0324] mb-4">Your cart is empty</h1>
        <p className="text-gray-500 mb-8">
          Looks like you haven't added anything to your cart yet.
        </p>
        <Link
          to="/products"
          className="inline-block rounded-md bg-[#3D0324] px-8 py-3.5 text-sm font-bold text-white transition-colors hover:bg-[#2A0219]"
        >
          CONTINUE SHOPPING
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-gray-50 min-h-screen">
      <div className="mx-auto max-w-[1440px] px-4 py-8 lg:px-8">
        <h1 className="font-display text-3xl font-bold text-[#3D0324] mb-8">Shopping Cart</h1>

        <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
          {/* Left Column: Cart Items */}
          <div className="flex-1 space-y-4">
            <div className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6">
              <h2 className="text-lg font-bold text-gray-900 mb-6 border-b border-gray-100 pb-4">
                Items ({itemCount})
              </h2>

              <div className="space-y-6">
                {items.map((item) => {
                  const cust = item.lensCustomization || (item as any).lens_customization;
                  const primaryImage =
                    item.variant?.imageUrl ||
                    (item as any).imageUrl ||
                    (item as any).image ||
                    cust?.image_url ||
                    cust?.image;
                  const qty = item.quantity || 1;
                  const mrp = item.variant?.mrp ?? (item as any).mrp ?? 0;
                  const productName = item.variant?.productName || (item as any).productName || cust?.product_name || 'Unknown Product';
                  const color = item.variant?.color || (item as any).color || cust?.color || 'Unknown Color';

                  const lensPrice = item.lensOption?.additionalPrice ?? 0;
                  const lensPkgPrice = item.lensPackage?.price ?? (cust?.package_price ? Number(cust.package_price) : 0);
                  const addonPrice = cust?.addon_price ? Number(cust.addon_price) : 0;
                  const totalUpgradeCost = lensPrice + lensPkgPrice + addonPrice;
                  const price = Number(item.variant?.sellingPrice ?? (item as any).sellingPrice ?? 0);
                  const itemTotal = price + totalUpgradeCost;

                  let rx = item.prescription || item.prescriptionData || cust?.prescription || cust?.prescription_data || (item as any).prescriptions;
                  if (typeof rx === 'string') {
                    try { rx = JSON.parse(rx); } catch {}
                  }
                  const rxDetails = rx?.details || rx;
                  const odSph = rxDetails?.od?.sph ?? rxDetails?.odSph ?? rxDetails?.od_sph ?? rxDetails?.rightSph;
                  const osSph = rxDetails?.os?.sph ?? rxDetails?.osSph ?? rxDetails?.os_sph ?? rxDetails?.leftSph;
                  const hasPower = odSph !== undefined || osSph !== undefined;

                  return (
                    <div key={item.id} className="flex flex-col sm:flex-row gap-6 border-b border-gray-100 pb-6 last:border-0 last:pb-0">
                      {/* Item Image */}
                      <Link to={`/products/${item.variant?.productId || ''}`} className="h-32 w-40 shrink-0 rounded-xl bg-gray-50 border border-gray-200 p-2">
                        {primaryImage ? (
                          <img src={primaryImage} alt="Product" className="h-full w-full object-contain" />
                        ) : (
                          <div className="flex h-full items-center justify-center text-xs text-gray-400">No Image</div>
                        )}
                      </Link>

                      {/* Item Details */}
                      <div className="flex flex-1 flex-col justify-between">
                        <div className="flex justify-between items-start gap-4">
                          <div>
                            <Link to={`/products/${item.variant?.productId || ''}`} className="font-display text-lg font-bold text-[#3D0324] hover:underline">
                              {productName}
                            </Link>
                            <p className="mt-1 text-sm text-neutral-600">Color: {color}</p>
                            {(item.lensOption || item.lensPackage || cust) && (
                              <div className="mt-1 space-y-0.5">
                                {item.lensOption && <p className="text-sm text-neutral-600">Lens: {item.lensOption.lensName}</p>}
                                {(item.lensPackage?.name || cust?.package_name) && (
                                  <p className="text-sm text-neutral-600">Package: {item.lensPackage?.name || cust?.package_name}</p>
                                )}
                                {cust?.addon_name && Number(cust.addon_price || 0) > 0 && (
                                  <p className="text-sm text-neutral-600">Treatment: {cust.addon_name} (+{formatCurrencyINR(addonPrice)})</p>
                                )}
                                {item.prescriptionType === 'later' && (
                                  <p className="text-sm text-gray-500 mt-0.5">
                                    Prescription: <span className="font-medium text-amber-600">To be provided later</span>
                                  </p>
                                )}
                                {hasPower && (
                                  <p className="text-sm text-gray-500 mt-0.5 font-mono">
                                    Prescription: <span className="font-medium text-gray-900">OD: {odSph || '0.00'} | OS: {osSph || '0.00'}</span>
                                  </p>
                                )}
                                <p className="text-xs font-medium text-neutral-600 mt-1">
                                  Frame: <span className="font-semibold text-neutral-900">{formatCurrencyINR(price)}</span>
                                  {totalUpgradeCost > 0 && ` | Lens & Treatment: ${formatCurrencyINR(totalUpgradeCost)}`}
                                </p>
                              </div>
                            )}
                            {!(item.lensOption || item.lensPackage || cust) && (
                              <p className="mt-1 text-xs font-medium text-neutral-500">Frame Only</p>
                            )}
                          </div>
                          <div className="text-right">
                            <p className="text-lg font-bold text-gray-900">
                              {formatCurrencyINR(itemTotal)}
                            </p>
                            {mrp > price && totalUpgradeCost === 0 && (
                              <p className="text-xs text-neutral-400 line-through mt-1">
                                {formatCurrencyINR(mrp)}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="mt-4 flex items-center justify-between">
                          <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 p-1">
                            <button
                              onClick={() => updateQuantity(item.id, Math.max(1, qty - 1))}
                              className="rounded p-1 text-gray-600 hover:bg-gray-100 hover:text-[#3D0324] transition-colors"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="w-6 text-center text-sm font-semibold text-gray-800">{qty}</span>
                            <button
                              onClick={() => updateQuantity(item.id, qty + 1)}
                              className="rounded p-1 text-gray-600 hover:bg-gray-100 hover:text-[#3D0324] transition-colors"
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
            <div className="rounded-2xl border border-gray-200 bg-white p-6 sticky top-28">
              <h2 className="text-lg font-bold text-gray-900 mb-6">Bill Details</h2>

              <div className="space-y-4 text-sm">
                <div className="flex justify-between text-gray-500">
                  <span>Subtotal (Excl. GST)</span>
                  <span className="font-medium text-gray-800">{formatCurrencyINR(baseTotal)}</span>
                </div>
                <div className="flex justify-between text-gray-500">
                  <span>{getOrderTaxDetails({ items }).gstLabel}</span>
                  <span className="font-medium text-gray-800">{formatCurrencyINR(gstAmount)}</span>
                </div>
                <div className="flex justify-between text-xs text-gray-400 pl-2">
                  <span>{getOrderTaxDetails({ items }).splitLabel}</span>
                  <span>{formatCurrencyINR(gstAmount / 2)} each</span>
                </div>
                <div className="flex justify-between text-gray-500">
                  <span>Delivery Charges</span>
                  <span className="font-medium text-success">Free</span>
                </div>

                <div className="my-4 border-t border-gray-100" />

                <div className="flex justify-between items-center">
                  <span className="font-bold text-gray-900">Total Amount</span>
                  {/* Now using inclusiveTotal instead of grandTotal */}
                  <span className="text-xl font-bold text-[#3D0324]">{formatCurrencyINR(inclusiveTotal)}</span>
                </div>
              </div>

              <button
                onClick={handleCheckout}
                className="mt-8 flex w-full items-center justify-center gap-2 rounded-md bg-[#3D0324] py-4 text-sm font-bold text-white transition-colors hover:bg-[#2A0219]"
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