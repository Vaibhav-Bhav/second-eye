import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { ApiError } from '../middleware/error.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { productSchema } from '@secondeye/validation';
import { z } from 'zod';
import { searchLimiter } from '../middleware/rateLimit.middleware';
import {
  listProducts,
  getProductById,
  getProductVariants,
  getVariantById,
  getRelatedProducts,
  createProduct,
  updateProduct,
  archiveProduct,
  restoreProduct,
  deleteProductImage,
  getSimilarProducts,
  getFaceShapeRecommendations,
  getProductReviews,
  createProductReview,
  listPublicModels3D,
  listAdminModels3D,
  uploadVariantModel3D,
  deleteVariantModel3D,
} from '../controllers/products.controller';
import {
  importProducts,
  importExcelData,
  uploadBatchImages,
} from '../controllers/import.controller';
import { notImplemented } from '../controllers/_stub.controller';

const router = Router();

// Multer: memory storage for Excel + images with file validation
const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'excel') return cb(null, true);
    
    // Explicitly allow iPhone formats and standard images
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
    const allowedExts = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'];
    const ext = file.originalname.toLowerCase().match(/\.[^/.]+$/)?.[0] || '';

    if (allowedMimeTypes.includes(file.mimetype) || allowedExts.includes(ext)) {
      return cb(null, true);
    }
    
    cb(new Error(`Unsupported file type: ${file.originalname}`));
  }
});

// Dedicated multer for Excel-only upload (10MB limit)
const excelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = file.originalname.toLowerCase().match(/\.[^/.]+$/)?.[0] || '';
    if (['.xlsx', '.xls', '.csv'].includes(ext)) {
      return cb(null, true);
    }
    cb(new Error(`Only Excel files (.xlsx, .xls) are allowed: ${file.originalname}`));
  },
});

// Dedicated multer for batch image uploads (50MB limit per batch)
const batchImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
    const allowedExts = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'];
    const ext = file.originalname.toLowerCase().match(/\.[^/.]+$/)?.[0] || '';
    if (allowedMimeTypes.includes(file.mimetype) || allowedExts.includes(ext)) {
      return cb(null, true);
    }
    cb(new Error(`Unsupported file type: ${file.originalname}`));
  },
});

// Dedicated multer for user review photo uploads (up to 4 images, 10MB each)
const reviewUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
    const allowedExts = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'];
    const ext = file.originalname.toLowerCase().match(/\.[^/.]+$/)?.[0] || '';
    if (allowedMimeTypes.includes(file.mimetype) || allowedExts.includes(ext)) {
      return cb(null, true);
    }
    cb(new Error(`Only image files (.jpg, .png, .webp) are allowed: ${file.originalname}`));
  },
});

// Dedicated multer for 3D .glb uploads (20MB limit)
const glbUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = file.originalname.toLowerCase().match(/\.[^/.]+$/)?.[0] || '';
    if (ext === '.glb') {
      return cb(null, true);
    }
    cb(new ApiError(400, 'INVALID_FILE_TYPE', `Only .glb 3D model files are allowed: ${file.originalname}`) as any);
  },
});

const handleGlbUpload = (req: Request, res: Response, next: NextFunction) => {
  glbUpload.single('file')(req, res, (err: any) => {
    if (!err) return next();
    if (err instanceof ApiError) return next(err);
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(new ApiError(400, 'FILE_TOO_LARGE', '3D model file must be 20 MB or smaller.'));
    }
    return next(new ApiError(400, 'UPLOAD_ERROR', err?.message || 'Invalid 3D model upload.'));
  });
};

// Admin 3D Models Management (placed before /:id to avoid route collisions)
router.get('/models-3d', listPublicModels3D);
router.get('/admin/models-3d', requireAuth, requireRole('Owner', 'Branch Manager'), listAdminModels3D);
router.post('/variants/:variantId/model-3d', requireAuth, requireRole('Owner'), handleGlbUpload, uploadVariantModel3D);
router.delete('/variants/:variantId/model-3d', requireAuth, requireRole('Owner'), deleteVariantModel3D);

// Public browsing — Module 2
router.get('/', searchLimiter, listProducts);          // 4.1 Get Products
router.get('/search', searchLimiter, listProducts);    // 4.5 Search Products — same handler, ?q=
router.get('/recommendations', getFaceShapeRecommendations); // Face Shape AI recommendations
router.get('/compare', notImplemented);                // 4.6 Product Comparison (frontend-only per PRD Module 15; this just proxies bulk fetch)
router.get('/variants/:variantId', getVariantById);     // Fetch single variant (e.g. VTO 3D model URL)
router.get('/:id', getProductById);                     // 4.2 Get Product Details
router.get('/:id/variants', getProductVariants);        // 4.3 Get Product Variants
router.get('/:id/related', getRelatedProducts);         // 4.4 Get Related Products
router.get('/:id/similar', getSimilarProducts);         // Fallback logic similarity
router.get('/:id/reviews', getProductReviews);          // Real customer reviews & stats
router.post('/:id/reviews', requireAuth, reviewUpload.array('images', 4), createProductReview); // Submit product review

// Create a schema that allows variants array and supports categoryId/category_id & brandId/brand_id as UUID or name
const createProductSchema = z.object({
  categoryId: z.string().optional(),
  category_id: z.string().optional(),
  brandId: z.string().optional(),
  brand_id: z.string().optional(),
  modelNumber: z.string().min(1),
  productName: z.string().min(1),
  description: z.string().optional().nullable(),
  frameShape: z.string().optional().nullable(),
  frameMaterial: z.string().optional().nullable(),
  gender: z.enum(['Men', 'Women', 'Unisex', 'Kids']).optional(),
  isFeatured: z.boolean().optional(),
  isActive: z.boolean().optional(),
  gstRate: z.number().optional().nullable(),
  gst_rate: z.number().optional().nullable(),
  variants: z.array(z.any()).optional(),
}).refine((data) => !!(data.categoryId || data.category_id), {
  message: 'Category is required',
  path: ['categoryId'],
}).refine((data) => !!(data.brandId || data.brand_id), {
  message: 'Brand is required',
  path: ['brandId'],
});

const parseFormData = (req: Request, res: Response, next: NextFunction) => {
  if (req.body && req.body.data) {
    try {
      req.body = JSON.parse(req.body.data);
    } catch (e) {
      return res.status(400).json({ success: false, message: 'Invalid JSON payload in data field' });
    }
  }
  next();
};

// Owner-only management — Module 7
router.post('/', requireAuth, requireRole('Owner'), upload.any(), parseFormData, validateBody(createProductSchema), createProduct);
router.put('/:id', requireAuth, requireRole('Owner'), upload.any(), parseFormData, updateProduct); // partial update — not validateBody'd, see controller
router.delete('/images/:id', requireAuth, requireRole('Owner'), deleteProductImage);
router.delete('/:id', requireAuth, requireRole('Owner'), archiveProduct);
router.put('/:id/restore', requireAuth, requireRole('Owner'), restoreProduct);

// Chunked Bulk Excel Import endpoints
router.post(
  '/import-excel-data',
  requireAuth,
  requireRole('Owner'),
  excelUpload.single('excel'),
  importExcelData
);

router.post(
  '/upload-batch-images',
  requireAuth,
  requireRole('Owner'),
  batchImageUpload.array('images', 12),
  uploadBatchImages
);

// Excel bulk import (legacy fallback) — accepts multipart: one 'excel' file + multiple 'images' files
router.post(
  '/import',
  requireAuth,
  requireRole('Owner'),
  upload.fields([{ name: 'excel', maxCount: 1 }, { name: 'images', maxCount: 200 }]),
  importProducts
);

export default router;
