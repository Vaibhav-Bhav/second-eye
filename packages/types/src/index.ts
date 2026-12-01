// Shared domain types — used by both apps/web and apps/admin, and mirrored
// (loosely) by the backend's DB row types. Keep these in sync with
// supabase/migrations/0001_init_schema.sql when the schema changes.

export type UserRole = 'Owner' | 'Branch Manager' | 'Customer';

export interface Branch {
  id: string;
  branchName: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone?: string;
  email?: string;
  isActive: boolean;
}

export interface User {
  id: string;
  roleId: string;
  role?: UserRole;
  branchId?: string | null;
  fullName: string;
  email: string;
  phone?: string;
  profileImage?: string;
  isActive: boolean;
}

export interface Category {
  id: string;
  categoryName: string;
  displayOrder: number;
  isActive: boolean;
}

export interface Brand {
  id: string;
  brandName: string;
  logoUrl?: string;
  isActive: boolean;
}

export interface Product {
  id: string;
  categoryId: string;
  brandId: string;
  modelNumber: string;
  productName: string;
  description?: string;
  frameShape: string;
  frameMaterial?: string;
  gender?: 'Men' | 'Women' | 'Unisex' | 'Kids';
  isFeatured: boolean;
  isActive: boolean;
  // Denormalized rating rollup (see DDD Table 25 note + product_reviews trigger)
  averageRating: number;
  reviewCount: number;
  gstRate?: number;
  gst_rate?: number;
  variants?: ProductVariant[];
}

export interface ProductVariant {
  id: string;
  productId: string;
  color: string;
  frameSize?: string | null; // nullable — not every product has meaningful sizing
  fitSize?: string | null; // e.g. Small, Medium, Large
  sku: string;
  // NOTE: sellingPrice/mrp are pre-tax. Do not display these as "final price" —
  // GST is added at checkout/invoice time (owner confirmed: MRP + GST shown separately).
  sellingPrice: number;
  mrp: number;
  weight?: number;
  isActive: boolean;
  barcode?: string;
  displayOrder?: number;
  display_order?: number;
  averageRating: number;
  reviewCount: number;
  model3dUrl?: string | null;
  model_3d_url?: string | null;
  images?: ProductImage[];
}

export interface ProductImage {
  id: string;
  variantId: string;
  imageUrl: string;
  displayOrder: number;
  isPrimary: boolean;
  altText?: string;
}

export interface LensOption {
  id: string;
  lensName: string;
  description?: string;
  additionalPrice: number;
  isActive: boolean;
}

export interface LensPackage {
  id: string;
  name: string;
  description?: string;
  price: number;
  isActive: boolean;
}

export interface Prescription {
  rightSph: string;
  rightCyl: string;
  rightAxis: string;
  leftSph: string;
  leftCyl: string;
  leftAxis: string;
  patientName: string;
  patientPhone: string;
  pd?: string;
  lensPackageId?: string;
}

export interface CartRow {
  id: string;
  userId: string;
  variantId: string;
  lensTypeId?: string | null;
  lensPackageId?: string | null;
  prescription?: Prescription | null;
  quantity: number;
}

export interface BranchInventory {
  id: string;
  branchId: string;
  variantId: string;
  availableQuantity: number;
  reservedQuantity: number;
}

export type InventoryTransactionType =
  | 'STOCK_RECEIVED'
  | 'ONLINE_SALE'
  | 'OFFLINE_SALE'
  | 'ADJUSTMENT_INCREASE'
  | 'ADJUSTMENT_DECREASE'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN';

export interface Address {
  id: string;
  userId: string;
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  pincode: string;
  addressType: 'Home' | 'Office' | 'Other';
  isDefault: boolean;
}

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Ready for Dispatch'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export type PaymentStatus = 'Pending' | 'Success' | 'Failed';
// NOTE: "Refunded" intentionally excluded — no cash refunds, exchange only.

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  branchId: string;
  addressId: string;
  subtotal: number;
  discount: number;
  gst: number; // = sum of invoice.cgst + invoice.sgst + invoice.igst
  deliveryCharge: number;
  grandTotal: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  createdAt: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  variantId: string;
  lensTypeId?: string | null;
  lensPackageId?: string | null;
  prescription?: Prescription | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface Invoice {
  id: string;
  orderId: string;
  invoiceNumber: string;
  invoiceDate: string;
  invoicePdfUrl?: string;
  cgst: number;
  sgst: number;
  igst: number;
}

export interface ProductReview {
  id: string;
  productVariantId: string;
  userId: string;
  orderId: string;
  rating: 1 | 2 | 3 | 4 | 5;
  comment?: string;
  images: string[];
  isApproved: boolean;
  createdAt: string;
}

export interface Offer {
  id: string;
  offerName: string;
  offerType: 'Percentage' | 'Flat';
  discountValue: number;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export interface EyeTestRequestPayload {
  name: string;
  phone: string;
  email?: string;
  branchId: string;
  preferredDate?: string;
  notes?: string;
}

export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
}

export type TransferStatus = 'Pending' | 'In Transit' | 'Completed' | 'Cancelled';

export interface StockTransfer {
  id: string;
  variantId: string;
  sourceBranchId: string;
  destinationBranchId: string;
  quantity: number;
  transferStatus: TransferStatus;
  initiatedBy: string;
  receivedBy?: string | null;
  createdAt: string;
  completedAt?: string | null;
  // Denormalized for display
  variant?: ProductVariant;
  sourceBranch?: Branch;
  destinationBranch?: Branch;
}

export interface InventoryTransaction {
  id: string;
  branchInventoryId: string;
  transactionType: InventoryTransactionType;
  quantity: number;
  referenceId?: string | null;
  remarks?: string | null;
  performedBy: string;
  createdAt: string;
  // Denormalized for display
  performedByName?: string;
}

export interface Supplier {
  id: string;
  supplierName: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  isActive: boolean;
}

export interface ActivityLog {
  id: string;
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  ipAddress?: string | null;
  createdAt: string;
  // Denormalized
  userName?: string;
}

export interface DashboardKPIs {
  totalRevenue: number;
  totalOrders: number;
  lowStockCount: number;
  activeProductCount: number;
  recentOrders: Order[];
  lowStockItems: {
    branchId: string;
    branchName: string;
    variantId: string;
    sku: string;
    productName: string;
    color: string;
    availableQuantity: number;
  }[];
  topSellingProducts?: {
    productId: string;
    productName: string;
    totalUnitsSold: number;
    totalRevenue: number;
    imageUrl?: string;
  }[];
}

export interface BranchInventorySummary {
  branchId: string;
  branchName: string;
  variantId: string;
  sku: string;
  productName: string;
  color: string;
  availableQuantity: number;
  reservedQuantity: number;
}

export interface ApiError {
  success: false;
  message: string;
  error: { code: string };
}
