// Shared Zod schemas — used by React Hook Form on the frontend AND as the
// backend's request validation middleware input, per System_Architecture.docx.
// Keep frontend and backend in lockstep by importing from here, not duplicating.
import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export const registerSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(10).max(15),
  password: z.string().min(8),
});

export const addressSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Phone must be a valid 10-digit mobile number starting with 6–9'),
  addressLine1: z.string().trim().min(3, 'Address Line 1 must be at least 3 characters'),
  addressLine2: z.string().optional(),
  city: z.string().trim().min(2, 'City must be at least 2 characters').regex(/^[a-zA-Z\s.-]+$/, 'City must not contain special symbols'),
  state: z.string().trim().min(2, 'State must be at least 2 characters').regex(/^[a-zA-Z\s.-]+$/, 'State must not contain special symbols'),
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, 'PIN code must be exactly 6 digits'),
  addressType: z.enum(['Home', 'Office', 'Other']),
  isDefault: z.boolean().optional(),
});

export const productSchema = z.object({
  categoryId: z.string().uuid(),
  brandId: z.string().uuid(),
  modelNumber: z.string().min(1),
  productName: z.string().min(1),
  description: z.string().optional(),
  frameShape: z.string().min(1),
  frameMaterial: z.string().optional(),
  gender: z.enum(['Men', 'Women', 'Unisex', 'Kids']).optional(),
  isFeatured: z.boolean().optional(),
  isActive: z.boolean().optional(),
  gstRate: z.number().optional(),
  gst_rate: z.number().optional(),
});

export const productVariantSchema = z.object({
  productId: z.string().uuid(),
  color: z.string().min(1),
  frameSize: z.string().optional().nullable(), // nullable — not every product needs a size
  sku: z.string().min(1),
  sellingPrice: z.number().nonnegative(),
  mrp: z.number().nonnegative(),
  weight: z.number().optional(),
  model3dUrl: z.string().optional().nullable(),
}).refine((data) => data.mrp >= data.sellingPrice, {
  message: 'MRP must be greater than or equal to selling price',
  path: ['mrp'],
});

export const cartItemSchema = z.object({
  variantId: z.string().uuid(),
  lensTypeId: z.string().uuid().optional(),
  lens_type_id: z.string().uuid().optional(),
  lensPackageId: z.string().uuid().optional(),
  lens_package_id: z.string().uuid().optional(),
  quantity: z.number().int().positive(),
});

export const checkoutSchema = z.object({
  addressId: z.string().uuid(),
  paymentMethod: z.enum(['razorpay']),
});

export const reviewSchema = z.object({
  productVariantId: z.string().uuid(),
  orderId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(2000).optional(),
  images: z.array(z.string().url()).max(6).optional(),
});

export const eyeTestRequestSchema = z.object({
  name: z.string().min(2),
  phone: z.string().min(10).max(15),
  email: z.string().email().optional(),
  branchId: z.string().uuid(),
  preferredDate: z.string().optional(),
  notes: z.string().max(500).optional(),
});

export const inventoryAdjustmentSchema = z.object({
  variantId: z.string().uuid(),
  branchId: z.string().uuid(),
  quantity: z.number().int().positive(),
  direction: z.enum(['increase', 'decrease']),
  reason: z.string().min(3), // mandatory per PRD business rules
});

export const stockTransferSchema = z.object({
  variantId: z.string().uuid(),
  sourceBranchId: z.string().uuid(),
  destinationBranchId: z.string().uuid(),
  quantity: z.number().int().positive(),
}).refine((data) => data.sourceBranchId !== data.destinationBranchId, {
  message: 'Source and destination branch must differ',
  path: ['destinationBranchId'],
});

export const offerSchema = z.object({
  offerName: z.string().min(2),
  couponCode: z.string().trim().min(2).max(50).optional().nullable(),
  offerType: z.enum(['Percentage', 'Flat']),
  discountValue: z.number().positive(),
  startDate: z.string(),
  endDate: z.string(),
  isActive: z.boolean().optional(),
  variantIds: z.array(z.string().uuid()).optional(),
}).refine((data) => new Date(data.endDate) > new Date(data.startDate), {
  message: 'End date must be after start date',
  path: ['endDate'],
});

// ── Admin-specific schemas ───────────────────────────────────────────

export const managerCreateSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(10).max(15),
  password: z.string().min(8),
  branchId: z.string().uuid(),
});

export const managerUpdateSchema = z.object({
  fullName: z.string().min(2).optional(),
  email: z.string().email().optional(),
  phone: z.string().min(10).max(15).optional(),
  branchId: z.string().uuid().optional(),
});

export const branchSchema = z.object({
  branchName: z.string().min(2),
  address: z.string().min(5),
  city: z.string().min(2),
  state: z.string().min(2),
  pincode: z.string().min(4).max(10),
  phone: z.string().min(10).max(15).optional(),
  email: z.string().email().optional(),
});

export const offlineSaleItemSchema = z.object({
  productId: z.string().optional().nullable(),
  product_id: z.string().optional().nullable(),
  variantId: z.string().optional().nullable(),
  variant_id: z.string().optional().nullable(),
  lensId: z.string().optional().nullable(),
  lens_id: z.string().optional().nullable(),
  lensTypeId: z.string().optional().nullable(),
  lens_type_id: z.string().optional().nullable(),
  lensPackageId: z.string().optional().nullable(),
  lens_package_id: z.string().optional().nullable(),
  offerId: z.string().optional().nullable(),
  offer_id: z.string().optional().nullable(),
  prescriptionId: z.string().optional().nullable(),
  prescription_id: z.string().optional().nullable(),
  quantity: z.number().int().positive().default(1),
  is_custom: z.boolean().optional(),
  isCustom: z.boolean().optional(),
  name: z.string().optional(),
  item_name: z.string().optional(),
  custom_item_name: z.string().optional(),
  price: z.number().optional(),
  gst_rate: z.number().optional(),
  gstRate: z.number().optional(),
  category: z.string().optional(),
  prescription: z.record(z.any()).optional().nullable(),
}).passthrough();

export const offlineShippingAddressSchema = z.object({
  fullName: z.string().trim().optional(),
  full_name: z.string().trim().optional(),
  phone: z.string().trim().optional().or(z.literal('')),
  addressLine1: z.string().trim().optional(),
  address_line1: z.string().trim().optional(),
  addressLine2: z.string().trim().optional().nullable(),
  address_line2: z.string().trim().optional().nullable(),
  city: z.string().trim().optional(),
  state: z.string().trim().optional(),
  pincode: z.string().trim().optional(),
}).passthrough();

export const offlineSaleSchema = z.object({
  customerName: z.string().min(2),
  customerPhone: z.string().min(10).max(15),
  customerEmail: z.union([z.string().email(), z.literal('')]).optional(),
  customerId: z.string().optional().nullable(),
  customer_id: z.string().optional().nullable(),
  offerId: z.string().optional().nullable(),
  offer_id: z.string().optional().nullable(),
  prescriptionId: z.string().optional().nullable(),
  prescription_id: z.string().optional().nullable(),
  items: z.array(offlineSaleItemSchema).min(1),
  paymentMethod: z.enum(['Cash', 'UPI', 'Card', 'COD']),
  branchId: z.string().optional().nullable(),
  branch_id: z.string().optional().nullable(),
  delivery_method: z.enum(['STORE_PICKUP', 'HOME_DELIVERY', 'SHIPROCKET']).optional().default('STORE_PICKUP'),
  deliveryMethod: z.enum(['STORE_PICKUP', 'HOME_DELIVERY', 'SHIPROCKET']).optional(),
  shipping_address: offlineShippingAddressSchema.optional().nullable(),
  shippingAddress: offlineShippingAddressSchema.optional().nullable(),
}).passthrough();

export const stockReceiveSchema = z.object({
  variantId: z.string().uuid(),
  branchId: z.string().uuid(),
  quantity: z.number().int().positive(),
  supplierId: z.string().uuid().optional(),
  remarks: z.string().optional(),
});

export const orderStatusUpdateSchema = z.object({
  status: z.enum([
    'Pending',
    'Confirmed',
    'Processing',
    'Ready for Dispatch',
    'Shipped',
    'Delivered',
    'Cancelled',
  ]),
});

