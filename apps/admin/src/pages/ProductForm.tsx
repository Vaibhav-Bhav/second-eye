import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { productSchema } from '@secondeye/validation';
import { apiClient } from '../lib/api-client';
import { useQuery, useMutation } from '@tanstack/react-query';
import type { Product, ProductVariant, Category, Brand } from '@secondeye/types';
import { formatCurrencyINR } from '@secondeye/utils';
import type { z } from 'zod';

type ProductFormData = z.infer<typeof productSchema>;

interface VariantRow {
  id?: string;
  color: string;
  frameSize: string;
  sku: string;
  sellingPrice: number;
  mrp: number;
  weight: number | undefined;
  barcode: string;
}

export default function ProductForm() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Fetch product if editing
  const { data: existingProduct } = useQuery({
    queryKey: ['product', id],
    queryFn: () => apiClient.get<Product>(`/products/${id}`),
    enabled: isEdit,
  });

  // Fetch categories and brands for dropdowns
  const { data: categories } = useQuery({
    queryKey: ['categories-list'],
    queryFn: () => apiClient.get<Category[]>('/products?meta=categories'),
    staleTime: 300_000,
  });

  const { data: brands } = useQuery({
    queryKey: ['brands-list'],
    queryFn: () => apiClient.get<Brand[]>('/products?meta=brands'),
    staleTime: 300_000,
  });

  // Product form
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormData>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      categoryId: '',
      brandId: '',
      modelNumber: '',
      productName: '',
      description: '',
      frameShape: '',
      frameMaterial: '',
      gender: 'Unisex',
      isFeatured: false,
    },
  });

  // Variants managed separately (not part of productSchema)
  const [variants, setVariants] = useState<VariantRow[]>([
    { color: '', frameSize: '', sku: '', sellingPrice: 0, mrp: 0, weight: undefined, barcode: '' },
  ]);

  // Populate form when editing
  useEffect(() => {
    if (existingProduct) {
      reset({
        categoryId: existingProduct.categoryId,
        brandId: existingProduct.brandId,
        modelNumber: existingProduct.modelNumber,
        productName: existingProduct.productName,
        description: existingProduct.description ?? '',
        frameShape: existingProduct.frameShape,
        frameMaterial: existingProduct.frameMaterial ?? '',
        gender: existingProduct.gender ?? 'Unisex',
        isFeatured: existingProduct.isFeatured,
      });
      if (existingProduct.variants?.length) {
        setVariants(
          existingProduct.variants.map((v: ProductVariant) => ({
            id: v.id,
            color: v.color,
            frameSize: v.frameSize ?? '',
            sku: v.sku,
            sellingPrice: v.sellingPrice,
            mrp: v.mrp,
            weight: v.weight,
            barcode: v.barcode ?? '',
          })),
        );
      }
    }
  }, [existingProduct, reset]);

  // Submit
  const mutation = useMutation({
    mutationFn: async (data: ProductFormData) => {
      if (isEdit) {
        return apiClient.put(`/products/${id}`, { ...data, variants });
      }
      return apiClient.post('/products', { ...data, variants });
    },
    onSuccess: () => navigate('/products'),
    onError: (err) => {
      setSubmitError(err instanceof Error ? err.message : 'Failed to save product.');
    },
  });

  const onSubmit = (data: ProductFormData) => {
    setSubmitError(null);
    // Validate variants
    const invalid = variants.some(
      (v) => !v.color || !v.sku || v.mrp < v.sellingPrice,
    );
    if (invalid) {
      setSubmitError('Check variants: color and SKU are required, MRP must be ≥ selling price.');
      return;
    }
    mutation.mutate(data);
  };

  // Variant helpers
  const addVariant = () => {
    setVariants((prev) => [
      ...prev,
      { color: '', frameSize: '', sku: '', sellingPrice: 0, mrp: 0, weight: undefined, barcode: '' },
    ]);
  };

  const removeVariant = (index: number) => {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((_, i) => i !== index));
  };

  const updateVariant = (index: number, field: keyof VariantRow, value: string | number) => {
    setVariants((prev) =>
      prev.map((v, i) =>
        i === index ? { ...v, [field]: value } : v,
      ),
    );
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button
          type="button"
          className="btn-ghost !p-2"
          onClick={() => navigate('/products')}
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
          </svg>
        </button>
        <h2 className="text-xl font-bold text-neutral-900 font-display">
          {isEdit ? 'Edit Product' : 'New Product'}
        </h2>
      </div>

      {submitError && (
        <div className="rounded-lg bg-error-light border border-error/20 px-4 py-3">
          <p className="text-sm text-error">{submitError}</p>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Basic Info */}
        <div className="card p-5 space-y-4">
          <h3 className="text-sm font-semibold text-neutral-900">Basic Information</h3>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-neutral-900 mb-1.5">Product Name *</label>
              <input className={`input ${errors.productName ? 'border-error' : ''}`} {...register('productName')} />
              {errors.productName && <p className="mt-1 text-xs text-error">{errors.productName.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-900 mb-1.5">Model Number *</label>
              <input className={`input ${errors.modelNumber ? 'border-error' : ''}`} {...register('modelNumber')} />
              {errors.modelNumber && <p className="mt-1 text-xs text-error">{errors.modelNumber.message}</p>}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-neutral-900 mb-1.5">Category *</label>
              <select className={`input ${errors.categoryId ? 'border-error' : ''}`} {...register('categoryId')}>
                <option value="">Select category</option>
                {(categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.categoryName}</option>
                ))}
              </select>
              {errors.categoryId && <p className="mt-1 text-xs text-error">{errors.categoryId.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-900 mb-1.5">Brand *</label>
              <select className={`input ${errors.brandId ? 'border-error' : ''}`} {...register('brandId')}>
                <option value="">Select brand</option>
                {(brands ?? []).map((b) => (
                  <option key={b.id} value={b.id}>{b.brandName}</option>
                ))}
              </select>
              {errors.brandId && <p className="mt-1 text-xs text-error">{errors.brandId.message}</p>}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-neutral-900 mb-1.5">Frame Shape *</label>
              <input className={`input ${errors.frameShape ? 'border-error' : ''}`} placeholder="e.g. Round, Rectangle" {...register('frameShape')} />
              {errors.frameShape && <p className="mt-1 text-xs text-error">{errors.frameShape.message}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-900 mb-1.5">Frame Material</label>
              <input className="input" placeholder="e.g. Metal, Acetate" {...register('frameMaterial')} />
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-900 mb-1.5">Gender</label>
              <select className="input" {...register('gender')}>
                <option value="Unisex">Unisex</option>
                <option value="Men">Men</option>
                <option value="Women">Women</option>
                <option value="Kids">Kids</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-900 mb-1.5">Description</label>
            <textarea className="input min-h-[80px]" rows={3} {...register('description')} />
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" className="rounded border-neutral-300 text-primary focus:ring-primary" {...register('isFeatured')} />
            <span className="text-sm text-neutral-900">Featured product</span>
          </label>
        </div>

        {/* Variants */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-neutral-900">
              Variants
              <span className="ml-2 text-neutral-600 font-normal">({variants.length})</span>
            </h3>
            <button type="button" className="btn-secondary text-xs" onClick={addVariant}>
              + Add Variant
            </button>
          </div>

          {/* Pricing notice */}
          <div className="rounded-lg bg-warning-light/50 border border-warning/20 px-4 py-2.5">
            <p className="text-xs text-warning font-medium">
              💡 Prices are pre-tax. GST will be added at invoice/checkout time.
            </p>
          </div>

          <div className="space-y-4">
            {variants.map((variant, index) => (
              <div key={index} className="rounded-lg border border-neutral-300/50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-neutral-600">
                    Variant {index + 1}
                  </span>
                  {variants.length > 1 && (
                    <button
                      type="button"
                      className="text-xs text-error hover:underline"
                      onClick={() => removeVariant(index)}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">Color *</label>
                    <input
                      className="input text-sm"
                      value={variant.color}
                      onChange={(e) => updateVariant(index, 'color', e.target.value)}
                      placeholder="e.g. Black"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">
                      Frame Size <span className="text-neutral-600/50">(optional)</span>
                    </label>
                    <input
                      className="input text-sm"
                      value={variant.frameSize}
                      onChange={(e) => updateVariant(index, 'frameSize', e.target.value)}
                      placeholder="e.g. 52-18-140"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">SKU *</label>
                    <input
                      className="input text-sm font-mono"
                      value={variant.sku}
                      onChange={(e) => updateVariant(index, 'sku', e.target.value)}
                      placeholder="e.g. SE-RB-001-BLK"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">Barcode</label>
                    <input
                      className="input text-sm font-mono"
                      value={variant.barcode}
                      onChange={(e) => updateVariant(index, 'barcode', e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">Selling Price (₹) *</label>
                    <input
                      type="number"
                      className="input text-sm"
                      value={variant.sellingPrice || ''}
                      onChange={(e) => updateVariant(index, 'sellingPrice', Number(e.target.value))}
                      min={0}
                      step={0.01}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">MRP (₹) *</label>
                    <input
                      type="number"
                      className={`input text-sm ${variant.mrp < variant.sellingPrice ? 'border-error' : ''}`}
                      value={variant.mrp || ''}
                      onChange={(e) => updateVariant(index, 'mrp', Number(e.target.value))}
                      min={0}
                      step={0.01}
                    />
                    {variant.mrp < variant.sellingPrice && variant.mrp > 0 && (
                      <p className="text-xs text-error mt-1">MRP must be ≥ selling price</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-600 mb-1">Weight (g)</label>
                    <input
                      type="number"
                      className="input text-sm"
                      value={variant.weight ?? ''}
                      onChange={(e) => updateVariant(index, 'weight', e.target.value ? Number(e.target.value) : undefined as unknown as number)}
                      min={0}
                      step={0.1}
                    />
                  </div>
                </div>
                {variant.sellingPrice > 0 && (
                  <p className="text-xs text-neutral-600">
                    Display: {formatCurrencyINR(variant.sellingPrice)} (pre-tax)
                    {variant.mrp > variant.sellingPrice && (
                      <span className="ml-2 line-through text-neutral-600/50">
                        {formatCurrencyINR(variant.mrp)}
                      </span>
                    )}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => navigate('/products')}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={isSubmitting || mutation.isPending}
          >
            {(isSubmitting || mutation.isPending) ? (
              <span className="flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Saving…
              </span>
            ) : isEdit ? 'Update Product' : 'Create Product'}
          </button>
        </div>
      </form>
    </div>
  );
}
