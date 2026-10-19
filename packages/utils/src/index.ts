export function formatCurrencyINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
}

// Selling price shown on listing/PDP is pre-tax (owner-confirmed: MRP + GST,
// not tax-inclusive display). This computes the tax-inclusive total for the
// checkout summary — do NOT use this for the badge price on product cards.
export function calculateGstSplit(
  amount: number,
  gstRatePercent: number,
  isIntraState: boolean
): { cgst: number; sgst: number; igst: number; total: number } {
  const totalGst = (amount * gstRatePercent) / 100;
  if (isIntraState) {
    const half = totalGst / 2;
    return { cgst: half, sgst: half, igst: 0, total: totalGst };
  }
  return { cgst: 0, sgst: 0, igst: totalGst, total: totalGst };
}

/**
 * Calculates base price and GST split for GST-inclusive line items.
 * Category 'sunglasses' automatically triggers 18% GST (9% CGST + 9% SGST),
 * otherwise defaults to 5% GST (2.5% CGST + 2.5% SGST).
 */
export function calculateLineGst(
  inclusivePrice: number,
  categoryOrRate?: string | number,
  isIntraState: boolean = true
): {
  basePrice: number;
  gstRatePercent: number;
  totalGst: number;
  cgst: number;
  sgst: number;
  igst: number;
} {
  let ratePercent = 5;
  if (typeof categoryOrRate === 'number') {
    ratePercent = (categoryOrRate === 18 || categoryOrRate === 0.18) ? 18 : 5;
  } else if (typeof categoryOrRate === 'string') {
    const cat = categoryOrRate.trim().toLowerCase();
    ratePercent = (cat === 'sunglasses' || cat === 'sunglass' || cat === '18' || cat === '18%') ? 18 : 5;
  }
  const rateMultiplier = 1 + ratePercent / 100;
  const basePrice = inclusivePrice / rateMultiplier;
  const totalGst = inclusivePrice - basePrice;
  if (isIntraState) {
    const half = totalGst / 2;
    return { basePrice, gstRatePercent: ratePercent, totalGst, cgst: half, sgst: half, igst: 0 };
  }
  return { basePrice, gstRatePercent: ratePercent, totalGst, cgst: 0, sgst: 0, igst: totalGst };
}

export function generateOrderNumber(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SE-${ts}-${rand}`;
}

export function generateInvoiceNumber(sequence: number): string {
  const year = new Date().getFullYear();
  return `INV-${year}-${String(sequence).padStart(6, '0')}`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function isValidIndianPincode(pincode: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pincode);
}

export function isValidIndianPhone(phone: string): boolean {
  return /^[6-9]\d{9}$/.test(phone.replace(/^\+91/, ''));
}

export interface OrderTaxDetails {
  gstLabel: string;
  splitLabel: string;
  rateType: '18' | 'mixed' | '5';
  effectiveRate?: number;
}

/**
 * Dynamically determines effective GST rate and formatted labels for an order.
 * - If 18%: "GST (18%)" and "CGST (9%) + SGST (9%)"
 * - If mixed 5% and 18%: "GST (Mixed 5% / 18%)" and "CGST + SGST Split"
 * - Default 5%: "GST (5%)" and "CGST (2.5%) + SGST (2.5%)"
 */
export function getOrderTaxDetails(order: any): OrderTaxDetails {
  if (!order) {
    return {
      gstLabel: 'GST (5%)',
      splitLabel: 'CGST (2.5%) + SGST (2.5%)',
      rateType: '5',
      effectiveRate: 5,
    };
  }

  // 1. Check explicit breakdown flags if present (e.g. Offline billing response)
  const breakdown = order.taxBreakdown || order.tax_breakdown;
  if (breakdown?.has18 && breakdown?.has5) {
    return {
      gstLabel: 'GST (Mixed 5% / 18%)',
      splitLabel: 'CGST + SGST Split',
      rateType: 'mixed',
    };
  }

  // 2. Check items if available
  const items: any[] = order.order_items || order.items || [];
  let itemHas18 = false;
  let itemHas5 = false;

  for (const item of items) {
    const rawRate = Number(
      item.gst_rate ??
      item.gstRate ??
      item.lens_customization?.gst_rate ??
      item.lens_customization?.gstRate
    );
    const category = (
      item.category ||
      item.category_name ||
      item.categories?.category_name ||
      item.product_variants?.products?.categories?.category_name ||
      item.product_variants?.products?.category ||
      item.lens_customization?.category ||
      ''
    ).toString().trim().toLowerCase();

    const is18 = rawRate === 18 || rawRate === 0.18 || category === 'sunglasses' || category === 'sunglass';
    const is5 = rawRate === 5 || rawRate === 0.05 || (category && category !== 'sunglasses' && category !== 'sunglass');

    if (is18) itemHas18 = true;
    if (is5) itemHas5 = true;
  }

  if (itemHas18 && itemHas5) {
    return {
      gstLabel: 'GST (Mixed 5% / 18%)',
      splitLabel: 'CGST + SGST Split',
      rateType: 'mixed',
    };
  }

  // 3. Derive effective percentage from tax amount and subtotal
  const taxAmount = Number(order.gst ?? order.tax_amount ?? order.taxAmount ?? 0);
  const grandTotal = Number(order.grandTotal ?? order.grand_total ?? order.totalAmount ?? order.total_amount ?? 0);
  const delivery = Number(order.deliveryCharge ?? order.delivery_charge ?? 0);
  const discount = Number(order.discount ?? 0);

  // Subtotal (pre-tax base):
  // Check order.subtotal, or (grandTotal - delivery - taxAmount + discount), or (grandTotal - taxAmount)
  let subtotal = Number(order.subtotal);
  if (!subtotal || subtotal <= 0) {
    if (grandTotal > 0 && taxAmount > 0) {
      subtotal = grandTotal - delivery - taxAmount + discount;
      if (subtotal <= 0) {
        subtotal = grandTotal - taxAmount;
      }
    }
  }

  if (subtotal > 0 && taxAmount > 0) {
    const effectivePercent = Math.round((taxAmount / subtotal) * 100);
    if (effectivePercent >= 18) {
      return {
        gstLabel: 'GST (18%)',
        splitLabel: 'CGST (9%) + SGST (9%)',
        rateType: '18',
        effectiveRate: 18,
      };
    }
    if (effectivePercent > 5 && effectivePercent < 18) {
      return {
        gstLabel: 'GST (Mixed 5% / 18%)',
        splitLabel: 'CGST + SGST Split',
        rateType: 'mixed',
        effectiveRate: effectivePercent,
      };
    }
  }

  // 4. Check explicit order or invoice gst_rate, or items with only 18%
  const orderGstRate = Number(
    order.gst_rate ??
    order.gstRate ??
    order.invoice?.gst_rate ??
    order.invoices?.[0]?.gst_rate
  );

  if (orderGstRate === 18 || orderGstRate === 0.18 || (itemHas18 && !itemHas5)) {
    return {
      gstLabel: 'GST (18%)',
      splitLabel: 'CGST (9%) + SGST (9%)',
      rateType: '18',
      effectiveRate: 18,
    };
  }

  // Default to 5%
  return {
    gstLabel: 'GST (5%)',
    splitLabel: 'CGST (2.5%) + SGST (2.5%)',
    rateType: '5',
    effectiveRate: 5,
  };
}

