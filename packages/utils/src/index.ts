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
