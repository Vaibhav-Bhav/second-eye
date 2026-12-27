import { useState, useMemo, useEffect } from 'react';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiClient } from '../lib/api-client';
import { useAuth } from '../contexts/AuthContext';
import { formatCurrencyINR, getOrderTaxDetails } from '@secondeye/utils';

interface PrescriptionValues {
  odSph?: string;
  odCyl?: string;
  odAxis?: string;
  odAdd?: string;
  osSph?: string;
  osCyl?: string;
  osAxis?: string;
  osAdd?: string;
  pd?: string;
  lensPackageId?: string;
  lensAddon?: 'clear' | 'photochromatic';
}

interface ItemFormValue {
  isCustom: boolean;
  variantId?: string;
  name?: string;
  price?: number;
  quantity: number;
  gstRate?: number; // 2.5 | 5 | 9 | 18
  hasPrescription: boolean;
  prescription: PrescriptionValues;
}

interface ShippingAddressFormValues {
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
}

interface OfflineBillingFormValues {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  paymentMethod: 'Cash' | 'UPI' | 'Card' | 'COD';
  branchId: string;
  deliveryMethod: 'STORE_PICKUP' | 'HOME_DELIVERY';
  shippingAddress: ShippingAddressFormValues;
  items: ItemFormValue[];
}

const LENS_PACKAGE_PRICES: Record<string, number> = {
  '8a000001-0000-0000-0000-000000000001': 750,
  '8a000001-0000-0000-0000-000000000002': 999,
  '8a000001-0000-0000-0000-000000000003': 1499,
  '8a000001-0000-0000-0000-000000000004': 1999,
  '8a000002-0000-0000-0000-000000000001': 999,
  '8a000002-0000-0000-0000-000000000002': 1499,
  '8a000002-0000-0000-0000-000000000003': 1999,
  '8a000002-0000-0000-0000-000000000004': 2499,
};

function getLensAddonPrice(lensPackageId?: string | null, lensAddon?: string): number {
  if (!lensPackageId || lensAddon !== 'photochromatic') return 0;
  return lensPackageId.startsWith('8a000002-') ? 1000 : 500;
}

interface CompletedSale {
  orderId: string;
  orderNumber: string;
  invoiceId?: string;
  invoiceNumber?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  subtotal: number;
  gst: number;
  grandTotal: number;
  totalCgst?: number;
  totalSgst?: number;
  taxBreakdown?: any;
  deliveryMethod?: 'STORE_PICKUP' | 'HOME_DELIVERY' | 'SHIPROCKET';
  shippingAddress?: {
    full_name?: string;
    phone?: string;
    address_line1?: string;
    address_line2?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  courierStatus?: string | null;
  courierWarning?: string | null;
  shipmentId?: string | null;
  paymentMethod?: string;
  paymentStatus?: string;
  amountPaid?: number;
  balanceDue?: number;
}

interface VariantOption {
  id: string;
  label: string;
  price: number;
  color?: string;
  sku?: string;
  productName?: string;
  category?: string;
  isSunglasses?: boolean;
  gstRate?: number;
}

export default function OfflineBilling() {
  const { user } = useAuth();
  const [saleResult, setSaleResult] = useState<CompletedSale | null>(null);
  const completedSale = saleResult;
  const [formError, setFormError] = useState<string | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [sendingWhatsApp, setSendingWhatsApp] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [whatsappSuccess, setWhatsappSuccess] = useState(false);
  const [emailSuccess, setEmailSuccess] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { isSubmitting },
  } = useForm<OfflineBillingFormValues>({
    mode: 'onChange',
    defaultValues: {
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      paymentMethod: 'Cash',
      branchId: user?.branchId ?? '',
      deliveryMethod: 'STORE_PICKUP',
      shippingAddress: {
        addressLine1: '',
        addressLine2: '',
        city: '',
        state: '',
        pincode: '',
        phone: '',
      },
      items: [
        {
          isCustom: false,
          variantId: '',
          name: '',
          price: 0,
          quantity: 1,
          gstRate: 5,
          hasPrescription: false,
          prescription: {
            odSph: '',
            odCyl: '',
            odAxis: '',
            odAdd: '',
            osSph: '',
            osCyl: '',
            osAxis: '',
            osAdd: '',
            pd: '',
          },
        },
      ],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'items',
  });

  // Watch fields for live summary calculations with deep array subscription
  const watchedItems = useWatch({ control, name: 'items' });
  const items = watchedItems || [];
  const watchedBranchId = watch('branchId');
  const watchedDeliveryMethod = watch('deliveryMethod');
  const watchedCustomerPhone = watch('customerPhone');
  const watchedPaymentMethod = watch('paymentMethod');

  // Automatically reset COD to Cash when switching to In-Store Pickup
  useEffect(() => {
    if (watchedDeliveryMethod !== 'HOME_DELIVERY' && watchedPaymentMethod === 'COD') {
      setValue('paymentMethod', 'Cash', { shouldDirty: true, shouldValidate: true });
    }
  }, [watchedDeliveryMethod, watchedPaymentMethod, setValue]);

  // 1. Fetch branches
  const { data: branches } = useQuery({
    queryKey: ['branches-list'],
    queryFn: () => apiClient.get<{ id: string; branch_name: string; is_active?: boolean }[]>('/branches'),
    staleTime: 300_000,
  });

  // Ensure default branch_id is selected once /branches loads (especially for Owner accounts)
  useEffect(() => {
    if (watchedBranchId && watchedBranchId.trim() !== '') return;
    if (user?.branchId) {
      setValue('branchId', user.branchId, { shouldValidate: true });
      return;
    }
    if (branches && branches.length > 0) {
      const defaultBranch = branches.find((b) => b.is_active !== false) ?? branches[0];
      if (defaultBranch?.id) {
        setValue('branchId', defaultBranch.id, { shouldValidate: true });
      }
    }
  }, [branches, user?.branchId, watchedBranchId, setValue]);

  // 2. Fetch catalog products (Task 3A)
  const { data: productsData, isLoading: isLoadingProducts } = useQuery({
    queryKey: ['products-list-billing'],
    queryFn: () => apiClient.get<any>('/products?limit=100'),
    staleTime: 60_000,
  });

  const productsList = useMemo(() => {
    if (!productsData) return [];
    if (Array.isArray(productsData)) return productsData;
    return productsData?.products ?? productsData?.data?.products ?? [];
  }, [productsData]);

  // Flatten all variants from the products into a clean dropdown list with product configured GST detection
  const variantOptions: VariantOption[] = useMemo(() => {
    return productsList.flatMap((p: any): VariantOption[] => {
      const cat = (p.categoryName || p.category_name || p.categories?.category_name || p.category || '').toLowerCase();
      const isSunglasses = cat.includes('sunglass');
      const defaultGst = Number(p.gst_rate ?? p.gstRate ?? (isSunglasses ? 18 : 5));
      return (p.product_variants || p.variants || []).map((v: any): VariantOption => ({
        id: v.id,
        label: `${p.product_name || p.name || p.productName || 'Frame'} (${v.color || 'Standard'}) — ₹${v.selling_price ?? v.sellingPrice ?? 0} [SKU: ${v.sku || 'N/A'}] (${defaultGst}% GST${isSunglasses ? ' - Sunglasses' : ''})`,
        price: Number(v.selling_price ?? v.sellingPrice ?? 0),
        color: v.color,
        sku: v.sku,
        productName: p.product_name || p.name || p.productName,
        category: cat,
        isSunglasses,
        gstRate: defaultGst,
      }));
    });
  }, [productsList]);

  // Variant price lookup map
  const variantPriceMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of variantOptions) {
      map.set(v.id, v.price);
    }
    return map;
  }, [variantOptions]);

  // Live order calculations with dynamic per-item GST (2.5%, 5%, 9%, 18%)
  const { totalPayable, totalQty, gstAmount, totalCgst, totalSgst, subtotalExGst } = useMemo(() => {
    let payable = 0;
    let qty = 0;
    let totalTax = 0;
    let baseSum = 0;

    items.forEach((item) => {
      const itemQty = Number(item.quantity) || 1;
      qty += itemQty;

      let itemUnitPrice = 0;
      let itemGstRate = 5;

      if (item.isCustom) {
        itemUnitPrice = Number(item.price) || 0;
        itemGstRate = Number(item.gstRate ?? 5);
      } else if (item.variantId) {
        const found = variantOptions.find((v: VariantOption) => v.id === item.variantId);
        itemUnitPrice = found ? Number(found.price) : 0;
        itemGstRate = Number(item.gstRate ?? found?.gstRate ?? (found?.isSunglasses ? 18 : 5));
      }

      if (item.hasPrescription && item.prescription?.lensPackageId && LENS_PACKAGE_PRICES[item.prescription.lensPackageId]) {
        itemUnitPrice += LENS_PACKAGE_PRICES[item.prescription.lensPackageId];
        itemUnitPrice += getLensAddonPrice(item.prescription.lensPackageId, item.prescription.lensAddon);
      }

      const rowGross = itemUnitPrice * itemQty;
      const rateMultiplier = 1 + itemGstRate / 100;
      const rowBase = rowGross / rateMultiplier;
      const rowGst = rowGross - rowBase;

      payable += rowGross;
      baseSum += rowBase;
      totalTax += rowGst;
    });

    const roundedTax = Math.round(totalTax * 100) / 100;
    const roundedCgst = Math.round((totalTax / 2) * 100) / 100;
    const roundedSgst = Math.round((totalTax / 2) * 100) / 100;

    return {
      totalPayable: payable,
      totalQty: qty,
      gstAmount: roundedTax,
      totalCgst: roundedCgst,
      totalSgst: roundedSgst,
      subtotalExGst: Math.round(baseSum * 100) / 100,
    };
  }, [items, variantOptions]);

  // 3. Offline sale mutation
  const mutation = useMutation({
    mutationFn: (payload: any) => apiClient.post<any>('/billing/offline-sale', payload),
    onSuccess: (res, variables) => {
      setFormError(null);
      const resData = res?.data || res;
      setSaleResult({
        orderId: resData.orderId,
        orderNumber: resData.orderNumber,
        invoiceId: resData.invoiceId,
        invoiceNumber: resData.invoice?.invoiceNumber,
        customerName: variables.customerName,
        customerPhone: variables.customerPhone,
        customerEmail: variables.customerEmail,
        subtotal: resData.subtotal,
        gst: resData.gst,
        grandTotal: resData.grandTotal,
        totalCgst: resData.totalCgst ?? resData.invoice?.cgst ?? (resData.gst / 2),
        totalSgst: resData.totalSgst ?? resData.invoice?.sgst ?? (resData.gst / 2),
        taxBreakdown: resData.taxBreakdown,
        deliveryMethod: resData.deliveryMethod || variables.deliveryMethod,
        shippingAddress: resData.shippingAddress || variables.shippingAddress,
        courierStatus: resData.courierStatus,
        courierWarning: resData.courierWarning,
        shipmentId: resData.shipmentId,
        paymentMethod: resData.paymentMethod || variables.paymentMethod,
        paymentStatus: resData.paymentStatus,
        amountPaid: resData.amountPaid,
        balanceDue: resData.balanceDue,
      });
      setSendingWhatsApp(false);
      setSendingEmail(false);
      setWhatsappSuccess(false);
      setEmailSuccess(false);
    },
    onError: (err: any) => {
      setFormError(err instanceof Error ? err.message : 'Failed to complete sale. Check inputs and branch.');
    },
  });

  const onSubmit = (formData: OfflineBillingFormValues) => {
    setFormError(null);

    // Form validations
    if (!formData.customerName.trim()) {
      setFormError('Customer name is required.');
      return;
    }
    if (!formData.customerPhone.trim() || formData.customerPhone.trim().length < 10) {
      setFormError('Please enter a valid 10-digit customer phone number.');
      return;
    }

    const cleanUuid = (val: unknown): string | null =>
      typeof val === 'string' && val.trim() !== '' ? val.trim() : null;

    const branch = cleanUuid(formData.branchId) ?? cleanUuid(user?.branchId);
    if (!branch) {
      setFormError('Please select a fulfilling store branch.');
      return;
    }

    if (!formData.items || formData.items.length === 0) {
      setFormError('At least one item is required.');
      return;
    }

    for (let i = 0; i < formData.items.length; i++) {
      const itm = formData.items[i];
      if (itm.isCustom) {
        if (!itm.name?.trim()) {
          setFormError(`Item #${i + 1}: Please enter the custom item name or model description.`);
          return;
        }
        if (itm.price === undefined || Number(itm.price) < 0) {
          setFormError(`Item #${i + 1}: Please enter a valid price for ${itm.name || 'custom item'}.`);
          return;
        }
      } else {
        if (!itm.variantId) {
          setFormError(`Item #${i + 1}: Please select a catalog product variant.`);
          return;
        }
      }
    }

    if (formData.deliveryMethod === 'HOME_DELIVERY') {
      const addr = formData.shippingAddress;
      if (!addr?.addressLine1?.trim() || addr.addressLine1.trim().length < 3) {
        setFormError('Shipping Address Line 1 is required (at least 3 characters).');
        return;
      }
      if (!addr?.city?.trim() || addr.city.trim().length < 2) {
        setFormError('Shipping City is required.');
        return;
      }
      if (!addr?.state?.trim() || addr.state.trim().length < 2) {
        setFormError('Shipping State is required.');
        return;
      }
      const pincode = addr?.pincode?.trim() || '';
      if (!/^[1-9][0-9]{5}$/.test(pincode)) {
        setFormError('Please enter a valid 6-digit Indian PIN code (cannot start with 0).');
        return;
      }
      const rawRecPhone = (addr?.phone || formData.customerPhone || '').replace(/\D/g, '').slice(-10);
      if (rawRecPhone.length !== 10) {
        setFormError('Recipient phone must be a valid 10-digit number for delivery.');
        return;
      }
    }

    const isHomeDelivery = formData.deliveryMethod === 'HOME_DELIVERY';

    // Prepare payload (convert any empty-string optional UUIDs to null)
    const payload = {
      customerName: formData.customerName.trim(),
      customerPhone: formData.customerPhone.trim(),
      customerEmail: formData.customerEmail?.trim() || undefined,
      customer_id: cleanUuid((formData as any).customerId ?? (formData as any).customer_id),
      offer_id: cleanUuid((formData as any).offerId ?? (formData as any).offer_id),
      prescription_id: cleanUuid((formData as any).prescriptionId ?? (formData as any).prescription_id),
      paymentMethod: formData.paymentMethod,
      branchId: branch,
      branch_id: branch,
      deliveryMethod: formData.deliveryMethod,
      delivery_method: formData.deliveryMethod,
      shippingAddress: isHomeDelivery
        ? {
            addressLine1: formData.shippingAddress.addressLine1.trim(),
            addressLine2: formData.shippingAddress.addressLine2?.trim() || undefined,
            city: formData.shippingAddress.city.trim(),
            state: formData.shippingAddress.state.trim(),
            pincode: formData.shippingAddress.pincode.trim(),
            phone: (formData.shippingAddress.phone?.trim() || formData.customerPhone.trim()).replace(/\D/g, '').slice(-10),
            fullName: formData.customerName.trim(),
          }
        : undefined,
      shipping_address: isHomeDelivery
        ? {
            address_line1: formData.shippingAddress.addressLine1.trim(),
            address_line2: formData.shippingAddress.addressLine2?.trim() || undefined,
            city: formData.shippingAddress.city.trim(),
            state: formData.shippingAddress.state.trim(),
            pincode: formData.shippingAddress.pincode.trim(),
            phone: (formData.shippingAddress.phone?.trim() || formData.customerPhone.trim()).replace(/\D/g, '').slice(-10),
            full_name: formData.customerName.trim(),
          }
        : undefined,
      items: formData.items.map((item) => {
        const qty = Math.max(1, Number(item.quantity || 1));
        const lensPackageId = cleanUuid(item.hasPrescription ? item.prescription?.lensPackageId : null);
        const lensTypeId = cleanUuid(
          (item as any).lens_type_id ?? (item as any).lensTypeId ?? (item as any).lens_id ?? (item as any).lensId
        );
        const offerId = cleanUuid((item as any).offer_id ?? (item as any).offerId);
        const prescriptionId = cleanUuid((item as any).prescription_id ?? (item as any).prescriptionId);
        const rx = item.hasPrescription
          ? {
              ...item.prescription,
              lensPackageId: lensPackageId ?? undefined,
            }
          : undefined;
        const addonPrice = item.hasPrescription
          ? getLensAddonPrice(lensPackageId, item.prescription?.lensAddon)
          : 0;
        const addonName = item.hasPrescription && lensPackageId
          ? (item.prescription?.lensAddon === 'photochromatic' ? 'Photochromatic' : 'Clear (Default)')
          : undefined;

        if (item.isCustom) {
          const appliedGst = Number(item.gstRate || 5);
          return {
            is_custom: true,
            product_id: null,
            variant_id: null,
            item_name: item.name?.trim() || 'Custom In-Shop Item',
            name: item.name?.trim() || 'Custom In-Shop Item',
            price: Number(item.price || 0) + (lensPackageId && LENS_PACKAGE_PRICES[lensPackageId] ? LENS_PACKAGE_PRICES[lensPackageId] : 0) + addonPrice,
            quantity: qty,
            gst_rate: appliedGst,
            gstRate: appliedGst,
            prescription: rx,
            prescription_id: prescriptionId,
            offer_id: offerId,
            lens_id: lensTypeId,
            lens_type_id: lensTypeId,
            lens_package_id: lensPackageId,
            lensPackageId,
            addon_name: addonName,
            addon_price: addonPrice,
          };
        } else {
          const cleanVariantId = cleanUuid(item.variantId);
          const found = variantOptions.find((v) => v.id === cleanVariantId);
          const appliedGst = Number(item.gstRate ?? found?.gstRate ?? (found?.isSunglasses ? 18 : 5));
          return {
            is_custom: false,
            product_id: cleanUuid((item as any).product_id ?? (item as any).productId),
            variant_id: cleanVariantId,
            item_name: found?.label || 'Catalog Eyewear',
            name: found?.label || 'Catalog Eyewear',
            quantity: qty,
            price: (found ? Number(found.price) : 0) + (lensPackageId && LENS_PACKAGE_PRICES[lensPackageId] ? LENS_PACKAGE_PRICES[lensPackageId] : 0) + addonPrice,
            gst_rate: appliedGst,
            gstRate: appliedGst,
            category: found?.isSunglasses ? 'sunglasses' : 'eyeglasses',
            prescription: rx,
            prescription_id: prescriptionId,
            offer_id: offerId,
            lens_id: lensTypeId,
            lens_type_id: lensTypeId,
            lens_package_id: lensPackageId,
            lensPackageId,
            addon_name: addonName,
            addon_price: addonPrice,
          };
        }
      }),
    };

    mutation.mutate(payload);
  };

  const handleNewSale = () => {
    setSaleResult(null);
    setFormError(null);
    setSendingWhatsApp(false);
    setSendingEmail(false);
    setWhatsappSuccess(false);
    setEmailSuccess(false);
    const defaultBranchId =
      user?.branchId ||
      branches?.find((b) => b.is_active !== false)?.id ||
      branches?.[0]?.id ||
      '';
    reset({
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      paymentMethod: 'Cash',
      branchId: defaultBranchId,
      deliveryMethod: 'STORE_PICKUP',
      shippingAddress: {
        addressLine1: '',
        addressLine2: '',
        city: '',
        state: '',
        pincode: '',
        phone: '',
      },
      items: [
        {
          isCustom: false,
          variantId: '',
          name: '',
          price: 0,
          quantity: 1,
          gstRate: 5,
          hasPrescription: false,
          prescription: {
            odSph: '',
            odCyl: '',
            odAxis: '',
            odAdd: '',
            osSph: '',
            osCyl: '',
            osAxis: '',
            osAdd: '',
            pd: '',
          },
        },
      ],
    });
  };

  // Modal print handler
  const handlePrintInvoice = async () => {
    if (!saleResult) return;
    try {
      setIsPrinting(true);
      const token = localStorage.getItem('secondeye_access_token');
      const baseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api/v1';
      const res = await fetch(`${baseUrl}/orders/${saleResult.orderId}/invoice?format=html`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!res.ok) throw new Error('Could not fetch invoice');
      const htmlContent = await res.text();
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.open();
        printWindow.document.write(htmlContent);
        printWindow.document.close();
        printWindow.onload = () => printWindow.print();
        setTimeout(() => {
          try {
            printWindow.print();
          } catch (_) {}
        }, 500);
      }
    } catch (err) {
      console.error('Invoice print failed:', err);
      alert('Could not open tax invoice for printing.');
    } finally {
      setIsPrinting(false);
    }
  };

  // Wire "Send to WhatsApp"
  const handleSendWhatsApp = async () => {
    if (!saleResult) return;
    try {
      setSendingWhatsApp(true);
      const res = await apiClient.post<{ whatsappUrl?: string; invoiceUrl?: string }>(
        `/billing/invoices/${saleResult.orderId}/share`,
        { channel: 'whatsapp' }
      );
      setWhatsappSuccess(true);
      const targetUrl = res?.whatsappUrl || waFallbackUrl;
      if (targetUrl) {
        window.open(targetUrl, '_blank');
      }
    } catch (err: any) {
      console.error('Failed to send WhatsApp invoice via gateway, opening direct link:', err);
      if (waFallbackUrl) {
        window.open(waFallbackUrl, '_blank');
      }
    } finally {
      setSendingWhatsApp(false);
    }
  };

  // Wire "Send via Email"
  const handleSendEmail = async () => {
    if (!saleResult?.customerEmail) {
      alert('No email was provided for this customer.');
      return;
    }
    try {
      setSendingEmail(true);
      await apiClient.post(`/billing/invoices/${saleResult.orderId}/share`, { channel: 'email' });
      setEmailSuccess(true);
    } catch (err: any) {
      console.error('Failed to send Email invoice:', err);
      alert(err.response?.data?.message || 'Failed to send invoice email.');
    } finally {
      setSendingEmail(false);
    }
  };

  // WhatsApp fallback link
  const waFallbackUrl = useMemo(() => {
    if (!saleResult) return '';
    const cleanPhone = (saleResult.customerPhone || '').replace(/\D/g, '').slice(-10);
    const isHomeDelivery = saleResult.deliveryMethod === 'HOME_DELIVERY' || saleResult.deliveryMethod === 'SHIPROCKET';
    const isCod = saleResult.paymentMethod === 'COD';
    const invoiceMessage =
      `Hello ${saleResult.customerName},\nThank you for choosing SecondEye Optical!\n\n` +
      `🧾 Invoice / Order #${saleResult.orderNumber}\n` +
      `💰 Grand Total: ${formatCurrencyINR(saleResult.grandTotal)}${isCod ? ' (COD - Due on Delivery)' : ''}\n` +
      `📦 Fulfillment: ${isHomeDelivery ? 'Home Delivery via Shiprocket' : 'In-Store Handover'}\n` +
      `💳 Status: ${isCod ? 'Pending (COD - Collect ₹' + saleResult.grandTotal + ')' : (isHomeDelivery ? 'Confirmed & Paid' : 'Paid & Completed in Store')}\n\n` +
      `We appreciate your business! Feel free to contact us for your eyewear aftercare.`;
    return `https://api.whatsapp.com/send?phone=91${cleanPhone}&text=${encodeURIComponent(invoiceMessage)}`;
  }, [saleResult]);

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-neutral-200 pb-4">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900 font-display">Point of Sale (POS) Billing</h2>
          <p className="text-sm text-neutral-500">Record in-store walk-in sales, attach lens powers, and issue instant GST invoices.</p>
        </div>
        <div className="text-xs bg-rose-50 text-[#3B0B24] border border-rose-200 px-3 py-1.5 rounded-lg font-semibold self-start sm:self-auto">
          Offline Store Checkout
        </div>
      </div>

      {formError && (
        <div className="rounded-xl bg-error-light border border-error/30 p-4 flex items-start gap-3">
          <span className="text-error text-lg">⚠️</span>
          <div>
            <p className="text-sm font-semibold text-error">Check Billing Details</p>
            <p className="text-xs text-error/90 mt-0.5">{formError}</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Customer Information Card */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-neutral-100 pb-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#3B0B24]/10 text-[#3B0B24] font-bold text-xs">
              1
            </span>
            <h3 className="text-sm font-bold text-neutral-900 uppercase tracking-wider">Customer Information</h3>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Customer Name <span className="text-error">*</span>
              </label>
              <input
                className="input"
                {...register('customerName')}
                placeholder="e.g. Ramesh Patel"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Mobile Number <span className="text-error">*</span>
              </label>
              <input
                className="input"
                {...register('customerPhone')}
                placeholder="10-digit mobile number"
                type="tel"
                required
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Email Address <span className="text-neutral-400 font-normal">(Optional for E-Invoice)</span>
            </label>
            <input
              className="input"
              {...register('customerEmail')}
              placeholder="customer@example.com"
              type="email"
            />
          </div>
        </div>

        {/* Section 2: Delivery & Fulfillment Method */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-neutral-100 pb-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#3B0B24]/10 text-[#3B0B24] font-bold text-xs">
              2
            </span>
            <div>
              <h3 className="text-sm font-bold text-neutral-900 uppercase tracking-wider">Delivery & Fulfillment</h3>
              <p className="text-xs text-neutral-500">Choose between immediate in-store handover or doorstep courier dispatch</p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label
              className={`relative flex items-center gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition-all ${
                watchedDeliveryMethod === 'STORE_PICKUP'
                  ? 'border-[#3B0B24] bg-[#3B0B24]/5 text-neutral-900 shadow-sm'
                  : 'border-neutral-200 hover:border-neutral-300 text-neutral-600 bg-white'
              }`}
            >
              <input
                type="radio"
                value="STORE_PICKUP"
                {...register('deliveryMethod')}
                className="w-4 h-4 text-[#3B0B24] focus:ring-[#3B0B24]"
                onChange={(e) => {
                  register('deliveryMethod').onChange(e);
                  if (watch('paymentMethod') === 'COD') {
                    setValue('paymentMethod', 'Cash', { shouldDirty: true, shouldValidate: true });
                  }
                }}
              />
              <div className="text-left">
                <div className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                  <span>🏬 In-Store Pickup / Walk-in Handover</span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-neutral-200 text-neutral-700">Default</span>
                </div>
                <div className="text-[11px] text-neutral-500 mt-0.5">Customer receives eyewear directly at store counter</div>
              </div>
            </label>

            <label
              className={`relative flex items-center gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition-all ${
                watchedDeliveryMethod === 'HOME_DELIVERY'
                  ? 'border-[#3B0B24] bg-[#3B0B24]/5 text-neutral-900 shadow-sm'
                  : 'border-neutral-200 hover:border-neutral-300 text-neutral-600 bg-white'
              }`}
            >
              <input
                type="radio"
                value="HOME_DELIVERY"
                {...register('deliveryMethod')}
                className="w-4 h-4 text-[#3B0B24] focus:ring-[#3B0B24]"
                onChange={(e) => {
                  register('deliveryMethod').onChange(e);
                  const curPhone = watch('customerPhone');
                  const curRecPhone = watch('shippingAddress.phone');
                  if (!curRecPhone && curPhone) {
                    setValue('shippingAddress.phone', curPhone.trim());
                  }
                }}
              />
              <div className="text-left">
                <div className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                  <span>📦 Home Delivery (Shiprocket)</span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-100 text-purple-700">Courier</span>
                </div>
                <div className="text-[11px] text-neutral-500 mt-0.5">Direct doorstep delivery with automated courier tracking</div>
              </div>
            </label>
          </div>

          {/* Expandable Shipping Address Card */}
          {watchedDeliveryMethod === 'HOME_DELIVERY' && (
            <div className="mt-4 p-4 rounded-xl bg-purple-50/50 border border-purple-200 space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
              {/* Shiprocket Delivery Mode & Payment Dispatch Toggle */}
              <div className="p-3 bg-white rounded-lg border border-purple-200 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="text-xl leading-none mt-0.5">{watchedPaymentMethod === 'COD' ? '💵' : '💳'}</span>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-neutral-800">Shiprocket Dispatch Mode:</span>
                      {watchedPaymentMethod === 'COD' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse"></span>
                          COD — Courier Collects {formatCurrencyINR(totalPayable)} at Doorstep
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
                          Prepaid (Paid in Store — Courier will NOT collect money)
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-neutral-500 mt-1">
                      {watchedPaymentMethod === 'COD'
                        ? 'Courier instructions will be set to COD. Delivery partner must collect full order total before handing over eyewear.'
                        : 'Order marked Prepaid in Shiprocket. Courier will deliver eyewear without asking customer for payment.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextMethod = watchedPaymentMethod === 'COD' ? 'Cash' : 'COD';
                    setValue('paymentMethod', nextMethod, { shouldDirty: true, shouldValidate: true });
                  }}
                  className={`text-xs px-3 py-1.5 rounded-lg font-semibold border transition-all self-start sm:self-center shrink-0 cursor-pointer ${
                    watchedPaymentMethod === 'COD'
                      ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-700 shadow-xs'
                      : 'bg-purple-100 hover:bg-purple-200 text-purple-900 border-purple-300'
                  }`}
                >
                  {watchedPaymentMethod === 'COD' ? 'Switch to Prepaid (Store)' : 'Switch to COD (Doorstep)'}
                </button>
              </div>

              <div className="flex items-center justify-between pb-2 border-b border-purple-200/60">
                <div className="flex items-center gap-2">
                  <span className="text-base">📍</span>
                  <span className="text-xs font-bold text-neutral-800 uppercase tracking-wider">
                    Customer Shipping Address (Shiprocket)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const phone = watch('customerPhone');
                    if (phone) setValue('shippingAddress.phone', phone.trim());
                  }}
                  className="text-[11px] text-[#3B0B24] hover:underline font-semibold"
                >
                  Prefill Phone from Customer Mobile
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Shipping Address Line 1 (Street Address) <span className="text-error">*</span>
                  </label>
                  <input
                    className="input bg-white"
                    placeholder="e.g. Flat 402, Sunshine Heights, MG Road"
                    {...register('shippingAddress.addressLine1')}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Shipping Address Line 2 <span className="text-neutral-400 font-normal">(Apartment / Suite, Optional)</span>
                  </label>
                  <input
                    className="input bg-white"
                    placeholder="e.g. Near HDFC Bank, Landmark"
                    {...register('shippingAddress.addressLine2')}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    City <span className="text-error">*</span>
                  </label>
                  <input
                    className="input bg-white"
                    placeholder="e.g. Pune"
                    {...register('shippingAddress.city')}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    State <span className="text-error">*</span>
                  </label>
                  <input
                    className="input bg-white"
                    placeholder="e.g. Maharashtra"
                    {...register('shippingAddress.state')}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    PIN Code (6 digits) <span className="text-error">*</span>
                  </label>
                  <input
                    className="input bg-white font-mono"
                    placeholder="e.g. 411014"
                    maxLength={6}
                    {...register('shippingAddress.pincode')}
                  />
                  <p className="text-[10px] text-neutral-500 mt-0.5">Strict 6-digit Indian PIN code to prevent courier 422 errors</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Recipient Phone (10 digits) <span className="text-error">*</span>
                  </label>
                  <input
                    className="input bg-white font-mono"
                    placeholder="10-digit mobile"
                    maxLength={10}
                    type="tel"
                    {...register('shippingAddress.phone')}
                  />
                  <p className="text-[10px] text-neutral-500 mt-0.5">Courier dispatch SMS & OTP will be sent here</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Order Items Section */}
        <div className="card p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#3B0B24]/10 text-[#3B0B24] font-bold text-xs">
                3
              </span>
              <h3 className="text-sm font-bold text-neutral-900 uppercase tracking-wider">
                Order Items ({fields.length})
              </h3>
            </div>
            <button
              type="button"
              className="btn-secondary text-xs !py-1.5 inline-flex items-center gap-1"
              onClick={() =>
                append({
                  isCustom: false,
                  variantId: '',
                  name: '',
                  price: 0,
                  quantity: 1,
                  gstRate: 5,
                  hasPrescription: false,
                  prescription: {
                    odSph: '',
                    odCyl: '',
                    odAxis: '',
                    odAdd: '',
                    osSph: '',
                    osCyl: '',
                    osAxis: '',
                    osAdd: '',
                    pd: '',
                  },
                })
              }
            >
              <span>+ Add Item</span>
            </button>
          </div>

          <div className="space-y-4">
            {fields.map((field, index) => {
              const isCustom = Boolean(items[index]?.isCustom);
              const selectedVarId = items[index]?.variantId || '';
              const foundVariant = !isCustom && selectedVarId ? variantOptions.find((v: VariantOption) => v.id === selectedVarId) : null;

              let currentPrice = 0;
              let rowGstRate = 5;
              if (isCustom) {
                currentPrice = Number(items[index]?.price || 0);
                rowGstRate = Number(items[index]?.gstRate ?? 5);
              } else if (foundVariant) {
                currentPrice = Number(foundVariant.price);
                rowGstRate = Number(items[index]?.gstRate ?? foundVariant.gstRate ?? (foundVariant.isSunglasses ? 18 : 5));
              }
              const currentQty = Math.max(1, Number(items[index]?.quantity || 1));
              const rowTotal = currentPrice * currentQty;
              const rowBase = rowTotal / (1 + rowGstRate / 100);
              const rowGstAmount = rowTotal - rowBase;
              const hasPrescription = Boolean(items[index]?.hasPrescription);

              return (
                <div
                  key={field.id}
                  className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm space-y-3.5 transition-all"
                >
                  {/* Row Header: Item Type Toggle & Delete */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-neutral-500">#{index + 1}</span>
                      <div className="inline-flex rounded-lg border border-neutral-300 p-0.5 bg-neutral-100 text-xs font-medium">
                        <button
                          type="button"
                          onClick={() => {
                            setValue(`items.${index}.isCustom`, false, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
                          }}
                          className={`px-3 py-1 rounded-md transition-all ${
                            !isCustom
                              ? 'bg-white text-[#3B0B24] font-bold shadow-sm'
                              : 'text-neutral-600 hover:text-neutral-900'
                          }`}
                        >
                          Catalog Product
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setValue(`items.${index}.isCustom`, true, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
                            setValue(`items.${index}.variantId`, '', { shouldDirty: true });
                          }}
                          className={`px-3 py-1 rounded-md transition-all ${
                            isCustom
                              ? 'bg-[#3B0B24] text-white font-bold shadow-sm'
                              : 'text-neutral-600 hover:text-neutral-900'
                          }`}
                        >
                          Custom In-Shop Item
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="text-xs font-bold text-neutral-900 block">
                          Row Total: <span className="text-primary">{formatCurrencyINR(rowTotal)}</span>
                        </span>
                        <span className="text-[10px] text-neutral-500 font-medium">
                          ({rowGstRate}% GST: {formatCurrencyINR(rowGstAmount)})
                        </span>
                      </div>
                      {fields.length > 1 && (
                        <button
                          type="button"
                          className="btn-ghost !p-1 text-neutral-400 hover:text-error transition-colors"
                          onClick={() => remove(index)}
                          title="Remove item"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Item Inputs */}
                  {!isCustom ? (
                    /* Catalog Variant Selection */
                    <div className="grid gap-3 sm:grid-cols-12 items-end">
                      <div className="sm:col-span-6">
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-medium text-neutral-600">
                            Select Product Variant *
                          </label>
                          {foundVariant && (
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                rowGstRate === 18
                                  ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                  : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              }`}
                            >
                              {rowGstRate}% GST ({foundVariant.isSunglasses ? 'Sunglasses' : 'Catalog'})
                            </span>
                          )}
                        </div>
                        <select
                          className="input text-sm"
                          {...register(`items.${index}.variantId`, {
                            onChange: (e) => {
                              const selId = e.target.value;
                              setValue(`items.${index}.variantId`, selId, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
                              const found = variantOptions.find((v) => v.id === selId);
                              if (found) {
                                setValue(`items.${index}.gstRate`, found.gstRate ?? (found.isSunglasses ? 18 : 5), { shouldDirty: true, shouldTouch: true, shouldValidate: true });
                              }
                            },
                          })}
                          disabled={isLoadingProducts}
                        >
                          <option value="">
                            {isLoadingProducts ? 'Loading catalog variants...' : '-- Select Frame Variant --'}
                          </option>
                          {variantOptions.map((v: VariantOption) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          GST Rate *
                        </label>
                        <select
                          className="input text-sm font-medium"
                          {...register(`items.${index}.gstRate`, {
                            valueAsNumber: true,
                            onChange: (e) => {
                              const val = Number(e.target.value) || 5;
                              setValue(`items.${index}.gstRate`, val, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
                            },
                          })}
                          value={items[index]?.gstRate ?? foundVariant?.gstRate ?? 5}
                        >
                          <option value={2.5}>2.5% (1.25% CGST + 1.25% SGST)</option>
                          <option value={5}>5% (2.5% CGST + 2.5% SGST — Spectacles / Lenses)</option>
                          <option value={9}>9% (4.5% CGST + 4.5% SGST)</option>
                          <option value={18}>18% (9% CGST + 9% SGST — Sunglasses / Accessories)</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-neutral-600 mb-1">Qty *</label>
                        <input
                          type="number"
                          className="input text-sm"
                          {...register(`items.${index}.quantity`, {
                            valueAsNumber: true,
                            onChange: (e) => {
                              const val = Math.max(1, parseInt(e.target.value, 10) || 1);
                              setValue(`items.${index}.quantity`, val, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
                            },
                          })}
                          min={1}
                          defaultValue={1}
                        />
                      </div>
                    </div>
                  ) : (
                    /* Custom In-Shop Item Inputs */
                    <div className="grid gap-3 sm:grid-cols-12 items-end">
                      <div className="sm:col-span-5">
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          Item Name / Model / Service Description *
                        </label>
                        <input
                          type="text"
                          className="input text-sm"
                          {...register(`items.${index}.name`)}
                          placeholder="e.g. Lens Replacement / Walk-in Ray-Ban Repair"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          GST Rate *
                        </label>
                        <select
                          className="input text-sm font-medium"
                          {...register(`items.${index}.gstRate`, {
                            valueAsNumber: true,
                            onChange: (e) => {
                              const val = Number(e.target.value) || 5;
                              setValue(`items.${index}.gstRate`, val, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
                            },
                          })}
                          defaultValue={5}
                        >
                          <option value={2.5}>2.5% (1.25% CGST + 1.25% SGST)</option>
                          <option value={5}>5% (2.5% CGST + 2.5% SGST — Spectacles / Lenses)</option>
                          <option value={9}>9% (4.5% CGST + 4.5% SGST)</option>
                          <option value={18}>18% (9% CGST + 9% SGST — Sunglasses / Accessories)</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          Price (₹, Inclusive) *
                        </label>
                        <input
                          type="number"
                          className="input text-sm"
                          {...register(`items.${index}.price`, {
                            valueAsNumber: true,
                            onChange: (e) => {
                              const val = e.target.value === '' ? 0 : Number(e.target.value);
                              setValue(`items.${index}.price`, val, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
                            },
                          })}
                          placeholder="0.00"
                          min={0}
                          step="1"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-neutral-600 mb-1">Qty *</label>
                        <input
                          type="number"
                          className="input text-sm"
                          {...register(`items.${index}.quantity`, {
                            valueAsNumber: true,
                            onChange: (e) => {
                              const val = Math.max(1, parseInt(e.target.value, 10) || 1);
                              setValue(`items.${index}.quantity`, val, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
                            },
                          })}
                          min={1}
                          defaultValue={1}
                        />
                      </div>
                    </div>
                  )}

                  {/* Prescription Checkbox Toggle */}
                  <div className="pt-2 border-t border-neutral-100">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-neutral-700 hover:text-primary transition-colors">
                      <input
                        type="checkbox"
                        className="rounded border-neutral-300 text-primary focus:ring-primary h-4 w-4"
                        {...register(`items.${index}.hasPrescription`, {
                          onChange: (e) => {
                            setValue(`items.${index}.hasPrescription`, e.target.checked, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
                          },
                        })}
                      />
                      <span>Attach Prescription (OD / OS Powers)</span>
                    </label>

                    {/* Prescription Compact Grid */}
                    {hasPrescription && (
                      <div className="mt-3 rounded-lg bg-neutral-50 p-3.5 border border-neutral-200 space-y-2">
                        <div className="text-[11px] font-bold text-[#3B0B24] uppercase tracking-wider">
                          Optical Power Grid
                        </div>
                        <div className="grid grid-cols-5 gap-2 text-center text-xs">
                          <div className="font-bold text-neutral-500 text-left self-center">EYE</div>
                          <div className="font-semibold text-neutral-600">SPH</div>
                          <div className="font-semibold text-neutral-600">CYL</div>
                          <div className="font-semibold text-neutral-600">AXIS</div>
                          <div className="font-semibold text-neutral-600">ADD</div>

                          {/* OD */}
                          <div className="font-bold text-neutral-800 text-left self-center">OD (Right)</div>
                          <div>
                            <input
                              className="input !py-1 !px-1.5 text-center text-xs font-mono"
                              placeholder="0.00"
                              {...register(`items.${index}.prescription.odSph`)}
                            />
                          </div>
                          <div>
                            <input
                              className="input !py-1 !px-1.5 text-center text-xs font-mono"
                              placeholder="0.00"
                              {...register(`items.${index}.prescription.odCyl`)}
                            />
                          </div>
                          <div>
                            <input
                              className="input !py-1 !px-1.5 text-center text-xs font-mono"
                              placeholder="0°"
                              {...register(`items.${index}.prescription.odAxis`)}
                            />
                          </div>
                          <div>
                            <input
                              className="input !py-1 !px-1.5 text-center text-xs font-mono"
                              placeholder="+0.00"
                              {...register(`items.${index}.prescription.odAdd`)}
                            />
                          </div>

                          {/* OS */}
                          <div className="font-bold text-neutral-800 text-left self-center">OS (Left)</div>
                          <div>
                            <input
                              className="input !py-1 !px-1.5 text-center text-xs font-mono"
                              placeholder="0.00"
                              {...register(`items.${index}.prescription.osSph`)}
                            />
                          </div>
                          <div>
                            <input
                              className="input !py-1 !px-1.5 text-center text-xs font-mono"
                              placeholder="0.00"
                              {...register(`items.${index}.prescription.osCyl`)}
                            />
                          </div>
                          <div>
                            <input
                              className="input !py-1 !px-1.5 text-center text-xs font-mono"
                              placeholder="0°"
                              {...register(`items.${index}.prescription.osAxis`)}
                            />
                          </div>
                          <div>
                            <input
                              className="input !py-1 !px-1.5 text-center text-xs font-mono"
                              placeholder="+0.00"
                              {...register(`items.${index}.prescription.osAdd`)}
                            />
                          </div>
                        </div>

                        {/* PD Field */}
                        <div className="pt-2 border-t border-neutral-200/80 flex items-center justify-end gap-2">
                          <label className="text-xs font-medium text-neutral-600">Pupillary Distance (PD):</label>
                          <input
                            className="input !py-1 !px-2 w-24 text-center text-xs font-mono"
                            placeholder="e.g. 64 mm"
                            {...register(`items.${index}.prescription.pd`)}
                          />
                        </div>

                        {/* Lens Package Upgrade Dropdown */}
                        <div className="pt-2 border-t border-neutral-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <label className="text-xs font-semibold text-neutral-700">Lens Package Upgrade:</label>
                          <select
                            className="input !py-1 !px-2 text-xs font-medium max-w-sm bg-white"
                            {...register(`items.${index}.prescription.lensPackageId`)}
                          >
                            <option value="">-- No Lens Package (Frame Only) --</option>
                            <optgroup label="Single Vision, Zero Power, Reading">
                              <option value="8a000001-0000-0000-0000-000000000001">Standard BLUE Protection — ₹750</option>
                              <option value="8a000001-0000-0000-0000-000000000002">Premium Low Reflection BLUE Protection — ₹999</option>
                              <option value="8a000001-0000-0000-0000-000000000003">Driving Lenses — ₹1,499</option>
                              <option value="8a000001-0000-0000-0000-000000000004">High Index Lenses — ₹1,999</option>
                            </optgroup>
                            <optgroup label="Progressive, Bifocal">
                              <option value="8a000002-0000-0000-0000-000000000001">Standard BLUE Protection — ₹999</option>
                              <option value="8a000002-0000-0000-0000-000000000002">Wider Low Reflection BLUE Protection — ₹1,499</option>
                              <option value="8a000002-0000-0000-0000-000000000003">Driving Lenses — ₹1,999</option>
                              <option value="8a000002-0000-0000-0000-000000000004">High Index Lenses — ₹2,499</option>
                            </optgroup>
                          </select>
                        </div>

                        {/* Lens Treatment / Photochromatic Add-on */}
                        {items[index]?.prescription?.lensPackageId && (
                          <div className="pt-2 border-t border-neutral-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <label className="text-xs font-semibold text-neutral-700">Lens Treatment:</label>
                            <select
                              className="input !py-1 !px-2 text-xs font-medium max-w-sm bg-white"
                              {...register(`items.${index}.prescription.lensAddon`)}
                            >
                              <option value="clear">Clear (Default) — ₹0</option>
                              <option value="photochromatic">
                                Photochromatic — +₹
                                {items[index]?.prescription?.lensPackageId?.startsWith('8a000002-') ? '1,000' : '500'}
                              </option>
                            </select>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Payment & Branch Configuration */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-neutral-100 pb-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#3B0B24]/10 text-[#3B0B24] font-bold text-xs">
              4
            </span>
            <h3 className="text-sm font-bold text-neutral-900 uppercase tracking-wider">Payment & Branch</h3>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-neutral-700">Payment Method *</label>
                {watchedDeliveryMethod === 'HOME_DELIVERY' && watchedPaymentMethod === 'COD' && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                    COD Active
                  </span>
                )}
              </div>
              <select className="input" {...register('paymentMethod')}>
                <option value="Cash">Cash (Paid in Store)</option>
                <option value="UPI">UPI</option>
                <option value="Card">Debit / Credit Card</option>
                {watchedDeliveryMethod === 'HOME_DELIVERY' && (
                  <option value="COD">COD (Cash on Delivery)</option>
                )}
              </select>
              {watchedPaymentMethod === 'COD' && watchedDeliveryMethod === 'HOME_DELIVERY' && (
                <p className="text-[11px] text-amber-700 mt-1.5 font-medium flex items-center gap-1">
                  <span>ℹ️</span> Cash will be collected by Shiprocket delivery courier upon doorstep delivery.
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">Fulfilling Store Branch *</label>
              <select
                className="input"
                {...register('branchId')}
                disabled={user?.role === 'Branch Manager' && Boolean(user?.branchId)}
              >
                <option value="">-- Select Store Branch --</option>
                {branches?.map((b: any) => (
                  <option key={b.id} value={b.id}>
                    {b.branch_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Live Calculation Summary & Submit Button */}
        <div className="card p-5 bg-gradient-to-r from-neutral-50 to-rose-50/40 border border-neutral-200 space-y-4">
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between text-neutral-600 text-xs">
              <span>Total Quantity:</span>
              <span className="font-semibold text-neutral-800">{totalQty} pcs</span>
            </div>
            <div className="flex justify-between text-neutral-600 text-xs">
              <span>Subtotal (Excl. GST):</span>
              <span className="font-semibold text-neutral-800">{formatCurrencyINR(subtotalExGst)}</span>
            </div>
            <div className="flex justify-between text-neutral-600 text-xs">
              <span>Total Extracted GST:</span>
              <span className="font-semibold text-neutral-800">{formatCurrencyINR(gstAmount)}</span>
            </div>
            <div className="flex justify-between text-neutral-500 text-[11px] pl-2">
              <span>CGST + SGST Split:</span>
              <span>CGST: {formatCurrencyINR(totalCgst)} | SGST: {formatCurrencyINR(totalSgst)}</span>
            </div>
            <div className="border-t border-neutral-300/60 pt-2 flex justify-between items-center">
              <div>
                <span className="text-base font-bold text-neutral-900 block">
                  {watchedPaymentMethod === 'COD'
                    ? 'Grand Total (COD - Due on Delivery):'
                    : 'Total Payable (GST-inclusive):'}
                </span>
                {watchedPaymentMethod === 'COD' && (
                  <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                    COD / Pending Collection
                  </span>
                )}
              </div>
              <span className={`text-2xl font-black font-display ${watchedPaymentMethod === 'COD' ? 'text-amber-700' : 'text-primary'}`}>
                {formatCurrencyINR(totalPayable)}
              </span>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={isSubmitting || mutation.isPending || totalPayable <= 0}
              className={`btn-primary px-8 py-3 text-sm font-bold shadow-md transition-all disabled:opacity-50 ${
                watchedPaymentMethod === 'COD'
                  ? '!bg-amber-700 hover:!bg-amber-800 text-white'
                  : '!bg-[#3B0B24] hover:!bg-[#2A081A]'
              }`}
            >
              {isSubmitting || mutation.isPending
                ? 'Processing Sale & Invoice...'
                : watchedPaymentMethod === 'COD'
                ? `Complete Sale & Dispatch COD (${formatCurrencyINR(totalPayable)} Due)`
                : `Complete Sale & Print (${formatCurrencyINR(totalPayable)})`}
            </button>
          </div>
        </div>
      </form>

      {/* Post-Sale Success Modal (Task 3C) */}
      {saleResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="text-center mb-5">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-neutral-900 font-display">Sale Completed Successfully!</h3>
              <p className="text-xs text-neutral-500 mt-1">Official GST Tax Invoice has been generated.</p>
            </div>

            {/* Order Details Grid */}
            <div className="bg-neutral-50 rounded-xl p-4 border border-neutral-200/80 mb-5 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-neutral-500 text-xs">Order Number</span>
                <span className="font-mono font-bold text-neutral-900 text-xs">#{saleResult.orderNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500 text-xs">Customer Name</span>
                <span className="font-semibold text-neutral-900 text-xs">{saleResult.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500 text-xs">Contact Phone</span>
                <span className="font-mono text-neutral-900 text-xs">{saleResult.customerPhone}</span>
              </div>
              {saleResult.customerEmail && (
                <div className="flex justify-between">
                  <span className="text-neutral-500 text-xs">Customer Email</span>
                  <span className="text-neutral-900 text-xs">{saleResult.customerEmail}</span>
                </div>
              )}
              {saleResult.invoiceNumber && (
                <div className="flex justify-between">
                  <span className="text-neutral-500 text-xs">Invoice Number</span>
                  <span className="font-mono text-neutral-900 text-xs">{saleResult.invoiceNumber}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-neutral-500 text-xs">Delivery Mode</span>
                <span className="font-semibold text-neutral-900 text-xs">
                  {saleResult.deliveryMethod === 'HOME_DELIVERY' || saleResult.deliveryMethod === 'SHIPROCKET'
                    ? 'Home Delivery (Shiprocket)'
                    : 'In-Store Walk-in Handover'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500 text-xs">Payment Method</span>
                <span className="font-semibold text-neutral-900 text-xs">
                  {saleResult.paymentMethod === 'COD' ? 'Cash on Delivery (COD)' : saleResult.paymentMethod || 'Cash'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-neutral-500 text-xs">Payment Status</span>
                {saleResult.paymentMethod === 'COD' ? (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                    Pending (COD)
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                    Paid in Full
                  </span>
                )}
              </div>
              {(saleResult.deliveryMethod === 'HOME_DELIVERY' || saleResult.deliveryMethod === 'SHIPROCKET') && saleResult.shippingAddress && (
                <div className="flex justify-between">
                  <span className="text-neutral-500 text-xs">Destination</span>
                  <span className="font-semibold text-neutral-900 text-xs text-right">
                    {(saleResult.shippingAddress as any).city || 'Pune'}, {(saleResult.shippingAddress as any).pincode}
                  </span>
                </div>
              )}
              {saleResult.shipmentId && (
                <div className="flex justify-between">
                  <span className="text-neutral-500 text-xs">Shiprocket Shipment ID</span>
                  <span className="font-mono text-emerald-700 font-semibold text-xs">#{saleResult.shipmentId}</span>
                </div>
              )}
              {saleResult.courierWarning && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-xs">
                  <div className="font-semibold flex items-center gap-1 mb-0.5">
                    <span>⚠️ Shipment Notice</span>
                  </div>
                  <p className="text-[11px] leading-tight">{saleResult.courierWarning}</p>
                  <p className="mt-1 text-[10px] text-amber-700 font-mono">Status: Shipment Failed - Needs Review (Saved in OMS)</p>
                </div>
              )}
              <div className="border-t border-neutral-200/80 pt-2 space-y-1.5">
                <div className="flex justify-between text-xs text-neutral-600">
                  <span>Subtotal (Base Value)</span>
                  <span className="font-semibold text-neutral-800">{formatCurrencyINR(saleResult.subtotal)}</span>
                </div>

                {/* Dynamic Tax Breakdown */}
                {saleResult.taxBreakdown?.tiers && Object.keys(saleResult.taxBreakdown.tiers).length > 1 ? (
                  <>
                    {Object.entries(saleResult.taxBreakdown.tiers).map(([rateKey, tier]: [string, any]) => {
                      const rateNum = Number(rateKey);
                      const halfRate = (rateNum / 2).toFixed(2).replace(/\.00$/, '');
                      return (
                        <div key={rateKey} className="flex justify-between text-xs text-neutral-600">
                          <span>{rateNum}% GST Tier ({halfRate}% CGST + {halfRate}% SGST)</span>
                          <span className="font-semibold text-neutral-800">
                            {formatCurrencyINR(tier.totalTax ?? ((tier.cgst ?? 0) + (tier.sgst ?? 0)))}
                          </span>
                        </div>
                      );
                    })}
                    <div className="flex justify-between text-[11px] text-neutral-500 pl-2">
                      <span>Split</span>
                      <span>CGST: {formatCurrencyINR(saleResult.totalCgst ?? saleResult.gst / 2)} | SGST: {formatCurrencyINR(saleResult.totalSgst ?? saleResult.gst / 2)}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between text-xs text-neutral-600">
                      <span>{getOrderTaxDetails(saleResult).gstLabel}</span>
                      <span className="font-semibold text-neutral-800">{formatCurrencyINR(saleResult.gst)}</span>
                    </div>
                    <div className="flex justify-between text-[11px] text-neutral-500 pl-2">
                      <span>Split ({getOrderTaxDetails(saleResult).splitLabel})</span>
                      <span>CGST: {formatCurrencyINR(saleResult.totalCgst ?? saleResult.gst / 2)} | SGST: {formatCurrencyINR(saleResult.totalSgst ?? saleResult.gst / 2)}</span>
                    </div>
                  </>
                )}
              </div>

              {saleResult.paymentMethod === 'COD' ? (
                <>
                  <div className="flex justify-between text-xs text-neutral-600">
                    <span>Amount Paid</span>
                    <span className="font-semibold text-neutral-800">₹0.00</span>
                  </div>
                  <div className="flex justify-between text-xs font-bold text-amber-900 bg-amber-50 p-2 rounded-lg border border-amber-200">
                    <span>Balance Due on Delivery</span>
                    <span>{formatCurrencyINR(saleResult.grandTotal)}</span>
                  </div>
                  <div className="border-t border-neutral-200 pt-2 flex justify-between items-center">
                    <div>
                      <span className="font-bold text-neutral-900 text-sm block">Grand Total (COD - Due on Delivery)</span>
                      <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 mt-0.5">
                        COD / Pending Collection
                      </span>
                    </div>
                    <span className="font-bold text-amber-800 text-base">{formatCurrencyINR(saleResult.grandTotal)}</span>
                  </div>
                </>
              ) : (
                <div className="border-t border-neutral-200 pt-2 flex justify-between items-center">
                  <span className="font-bold text-neutral-900 text-sm">Grand Total (Paid)</span>
                  <span className="font-bold text-primary text-base">{formatCurrencyINR(saleResult.grandTotal)}</span>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="space-y-3">
              {/* Print Tax Invoice Button */}
              <button
                type="button"
                onClick={handlePrintInvoice}
                disabled={isPrinting}
                className="w-full flex items-center justify-center gap-2 bg-[#3B0B24] hover:bg-[#2A081A] text-white py-2.5 px-4 rounded-lg font-medium text-sm transition-colors shadow-sm disabled:opacity-50"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
                <span>{isPrinting ? 'Opening Tax Invoice...' : 'Print Tax Invoice'}</span>
              </button>

              {/* WhatsApp Sharing Buttons */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleSendWhatsApp}
                  disabled={sendingWhatsApp || whatsappSuccess}
                  className="flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white py-2 px-3 rounded-lg font-medium text-xs transition-colors shadow-sm disabled:opacity-50"
                >
                  <span>
                    {sendingWhatsApp
                      ? 'Sending...'
                      : whatsappSuccess
                      ? '✓ Sent to WhatsApp'
                      : 'Send to WhatsApp'}
                  </span>
                </button>
                <a
                  href={waFallbackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 border border-emerald-600 text-emerald-700 hover:bg-emerald-50 py-2 px-3 rounded-lg font-medium text-xs transition-colors text-center"
                >
                  <span>Open WhatsApp Direct ↗</span>
                </a>
              </div>

              {/* Send via Email Button */}
              <button
                type="button"
                onClick={handleSendEmail}
                disabled={!saleResult.customerEmail || sendingEmail}
                className="w-full flex items-center justify-center gap-2 border border-neutral-300 text-neutral-700 hover:bg-neutral-50 py-2 px-4 rounded-lg font-medium text-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                title={!saleResult.customerEmail ? 'No email entered for customer' : 'Send invoice via email'}
              >
                <span>
                  {sendingEmail
                    ? 'Sending...'
                    : emailSuccess
                    ? '✓ Email Sent'
                    : `Send via Email (${saleResult.customerEmail})`}
                </span>
              </button>

              {/* Start New Sale Button */}
              <div className="pt-2 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={handleNewSale}
                  className="w-full btn-secondary py-2 text-sm font-semibold"
                >
                  Start New Sale
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
