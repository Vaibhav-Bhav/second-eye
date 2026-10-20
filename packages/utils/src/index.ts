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
/**
 * Calculates base price and GST split for GST-inclusive line items.
 * Supports any GST rate (e.g. 2.5%, 5%, 9%, 18%).
 * Category 'sunglasses' defaults to 18% GST (9% CGST + 9% SGST),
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
    if (categoryOrRate > 0 && categoryOrRate < 1) {
      ratePercent = Number((categoryOrRate * 100).toFixed(2));
    } else if (categoryOrRate > 0) {
      ratePercent = categoryOrRate;
    }
  } else if (typeof categoryOrRate === 'string') {
    const cat = categoryOrRate.trim().toLowerCase();
    const parsedNum = parseFloat(cat.replace('%', ''));
    if (!isNaN(parsedNum) && parsedNum > 0) {
      ratePercent = parsedNum < 1 ? Number((parsedNum * 100).toFixed(2)) : parsedNum;
    } else if (cat === 'sunglasses' || cat === 'sunglass') {
      ratePercent = 18;
    } else {
      ratePercent = 5;
    }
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

export function generateOrderNumber(sequenceNum?: number): string {
  if (sequenceNum != null) {
    return `SE-${String(sequenceNum).padStart(4, '0')}`;
  }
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
  rateType: string;
  effectiveRate?: number;
}

/**
 * Dynamically determines effective GST rate and formatted labels for an order.
 * Supports 2.5%, 5%, 9%, 18%, mixed rates, and arbitrary rates.
 * Examples:
 * - 2.5%: "GST (2.5%)" and "CGST (1.25%) + SGST (1.25%)"
 * - 5%: "GST (5%)" and "CGST (2.5%) + SGST (2.5%)"
 * - 9%: "GST (9%)" and "CGST (4.5%) + SGST (4.5%)"
 * - 18%: "GST (18%)" and "CGST (9%) + SGST (9%)"
 * - Mixed: "GST (Mixed)" and "CGST + SGST Split"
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
  if (breakdown) {
    const activeTiers: number[] = [];
    if (breakdown.has18 || (breakdown.tier18?.totalTax && breakdown.tier18.totalTax > 0)) activeTiers.push(18);
    if (breakdown.has5 || (breakdown.tier5?.totalTax && breakdown.tier5.totalTax > 0)) activeTiers.push(5);
    if (breakdown.has9 || (breakdown.tier9?.totalTax && breakdown.tier9.totalTax > 0)) activeTiers.push(9);
    if (breakdown.has2_5 || (breakdown.tier2_5?.totalTax && breakdown.tier2_5.totalTax > 0)) activeTiers.push(2.5);

    if (activeTiers.length > 1) {
      return {
        gstLabel: 'GST (Mixed)',
        splitLabel: 'CGST + SGST Split',
        rateType: 'mixed',
      };
    } else if (activeTiers.length === 1) {
      const r = activeTiers[0];
      const half = Number((r / 2).toFixed(2));
      return {
        gstLabel: `GST (${r}%)`,
        splitLabel: `CGST (${half}%) + SGST (${half}%)`,
        rateType: String(r),
        effectiveRate: r,
      };
    }
  }

  // 2. Inspect order_items / items if available
  const items: any[] = order.order_items || order.items || [];
  const itemRates = new Set<number>();

  for (const item of items) {
    const rawRate = Number(
      item.gst_rate ??
      item.gstRate ??
      item.lens_customization?.gst_rate ??
      item.lens_customization?.gstRate ??
      item.product_variants?.products?.gst_rate
    );
    if (!isNaN(rawRate) && rawRate > 0) {
      itemRates.add(rawRate < 1 ? Number((rawRate * 100).toFixed(2)) : rawRate);
    } else {
      const category = (
        item.category ||
        item.category_name ||
        item.categories?.category_name ||
        item.product_variants?.products?.categories?.category_name ||
        item.product_variants?.products?.category ||
        item.lens_customization?.category ||
        ''
      ).toString().trim().toLowerCase();

      if (category.includes('sunglass')) {
        itemRates.add(18);
      } else if (category) {
        itemRates.add(5);
      }
    }
  }

  if (itemRates.size > 1) {
    return {
      gstLabel: 'GST (Mixed)',
      splitLabel: 'CGST + SGST Split',
      rateType: 'mixed',
    };
  }

  if (itemRates.size === 1) {
    const singleRate = Array.from(itemRates)[0];
    const half = Number((singleRate / 2).toFixed(2));
    return {
      gstLabel: `GST (${singleRate}%)`,
      splitLabel: `CGST (${half}%) + SGST (${half}%)`,
      rateType: String(singleRate),
      effectiveRate: singleRate,
    };
  }

  // 3. Check explicit order or invoice gst_rate
  const orderGstRate = Number(
    order.gst_rate ??
    order.gstRate ??
    order.invoice?.gst_rate ??
    order.invoices?.[0]?.gst_rate
  );

  if (!isNaN(orderGstRate) && orderGstRate > 0) {
    const rate = orderGstRate < 1 ? Number((orderGstRate * 100).toFixed(2)) : orderGstRate;
    const half = Number((rate / 2).toFixed(2));
    return {
      gstLabel: `GST (${rate}%)`,
      splitLabel: `CGST (${half}%) + SGST (${half}%)`,
      rateType: String(rate),
      effectiveRate: rate,
    };
  }

  // 4. Derive effective percentage from tax amount and subtotal
  const taxAmount = Number(order.gst ?? order.tax_amount ?? order.taxAmount ?? 0);
  const grandTotal = Number(order.grandTotal ?? order.grand_total ?? order.totalAmount ?? order.total_amount ?? 0);
  const delivery = Number(order.deliveryCharge ?? order.delivery_charge ?? 0);
  const discount = Number(order.discount ?? 0);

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
    const rawPct = (taxAmount / subtotal) * 100;
    const knownRates = [2.5, 5, 9, 18];
    const matched = knownRates.find((r) => Math.abs(rawPct - r) < 0.25);
    if (matched !== undefined) {
      const half = Number((matched / 2).toFixed(2));
      return {
        gstLabel: `GST (${matched}%)`,
        splitLabel: `CGST (${half}%) + SGST (${half}%)`,
        rateType: String(matched),
        effectiveRate: matched,
      };
    }
    const rounded = Math.round(rawPct * 10) / 10;
    return {
      gstLabel: `GST (Mixed ${rounded}%)`,
      splitLabel: 'CGST + SGST Split',
      rateType: 'mixed',
      effectiveRate: rounded,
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

