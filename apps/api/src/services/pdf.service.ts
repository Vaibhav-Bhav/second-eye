import puppeteer from 'puppeteer';
import { supabaseAdmin } from '../config/supabase';
import { renderTaxInvoiceHtml } from './invoice-template.service';
import { StorageService } from './storage.service';

/**
 * Renders an HTML document into an A4 PDF Buffer via headless Chromium.
 */
export async function renderHtmlToPdfBuffer(htmlContent: string): Promise<Buffer> {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(htmlContent, { waitUntil: 'load' });
    const pdfBytes = await page.pdf({ format: 'A4', printBackground: true });
    return Buffer.from(pdfBytes);
  } finally {
    await browser.close();
  }
}

/**
 * Generates an official GST Tax Invoice PDF for `order`, uploads it to Cloudflare R2
 * under `invoices/Invoice-<order_number>.pdf`, persists `invoice_pdf_url` on `invoices`,
 * and returns `{ pdfUrl, filename, pdfBuffer }`. If `reuseExisting` is true and a valid
 * public R2 URL already exists on the invoice row, returns it without re-rendering.
 */
export async function generateAndStoreOrderInvoicePdf(
  order: any,
  options: { reuseExisting?: boolean; fallbackId?: string } = {}
): Promise<{ pdfUrl: string | null; filename: string; pdfBuffer: Buffer | null }> {
  const filename = `Invoice-${order.order_number || order.id || options.fallbackId || 'TaxInvoice'}.pdf`;
  const invRecord = Array.isArray(order.invoices) ? order.invoices[0] : order.invoices;

  if (
    options.reuseExisting &&
    invRecord?.invoice_pdf_url &&
    typeof invRecord.invoice_pdf_url === 'string' &&
    invRecord.invoice_pdf_url.startsWith('https://')
  ) {
    return { pdfUrl: invRecord.invoice_pdf_url, filename, pdfBuffer: null };
  }

  const normalizedOrder = invRecord && Array.isArray(order.invoices)
    ? { ...order, invoices: invRecord }
    : order;

  const htmlContent = renderTaxInvoiceHtml(normalizedOrder);
  const pdfBuffer = await renderHtmlToPdfBuffer(htmlContent);

  let pdfUrl: string | null = null;
  try {
    pdfUrl = await StorageService.uploadBuffer('invoices', filename, pdfBuffer, 'application/pdf');
    await supabaseAdmin
      .from('invoices')
      .update({ invoice_pdf_url: pdfUrl })
      .eq('order_id', order.id);
  } catch (saveErr) {
    console.warn('[PdfService] Could not save invoice PDF to Cloudflare R2:', saveErr);
  }

  return { pdfUrl, filename, pdfBuffer };
}
