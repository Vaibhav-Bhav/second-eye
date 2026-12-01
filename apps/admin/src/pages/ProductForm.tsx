import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { productSchema } from '@secondeye/validation';
import { apiClient } from '../lib/api-client';
import { supabase } from '../lib/supabase';
import { useQuery } from '@tanstack/react-query';
import type { Product, ProductVariant, Category, Brand } from '@secondeye/types';
import { formatCurrencyINR } from '@secondeye/utils';
import type { z } from 'zod';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  arrayMove,
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

type ProductFormData = z.infer<typeof productSchema>;

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
function isUuid(val?: unknown): boolean {
  return typeof val === 'string' && UUID_REGEX.test(val.trim());
}

interface ImageItem {
  id: string; // stable identity used by dnd-kit (unique per-image, based on URL + index)
  imageUrl: string;
  displayOrder?: number;
  file?: File;
}

interface VariantRow {
  id?: string;
  color: string;
  frameSize: string;
  sku: string;
  sellingPrice: number;
  mrp: number;
  weight: number | undefined;
  barcode: string;
  model3dUrl?: string;
  display_order?: number;
  images?: ImageItem[];
  isUploading?: boolean;
}

// ── Sortable Image Thumbnail ──────────────────────────────────────────────────
function SortableImageItem({
  img,
  imgIdx,
  onRemove,
}: {
  img: ImageItem;
  imgIdx: number;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: img.id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    cursor: 'grab',
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className="relative group h-16 w-16 shrink-0 rounded border border-neutral-200 overflow-hidden bg-neutral-100 select-none"
    >
      <img src={img.imageUrl} alt={`Image ${imgIdx + 1}`} className="h-full w-full object-cover pointer-events-none" />
      {/* First image badge */}
      {imgIdx === 0 && (
        <span className="absolute bottom-0 left-0 right-0 text-[8px] text-center bg-primary/80 text-white py-0.5 leading-tight">
          Primary
        </span>
      )}
      <button
        type="button"
        className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center h-4 w-4 text-[10px]"
        onClick={(e) => { e.stopPropagation(); onRemove(); }}
      >
        ✕
      </button>
    </div>
  );
}

export default function ProductForm() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);

  // dnd-kit pointer sensor with a small distance threshold to avoid
  // accidental drags when the user just wants to click the × button.
  const dndSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  // Fetch product if editing
  const { data: existingProduct } = useQuery({
    queryKey: ['product', id],
    queryFn: () => apiClient.get<Product>(`/products/${id}`),
    enabled: isEdit,
  });

  // Fetch categories and brands for dropdowns
  const { data: categories } = useQuery({
    queryKey: ['categories-list'],
    queryFn: async () => {
      const { data, error } = await supabase.from('categories').select('id, category_name');
      if (error) throw error;
      return data.map((d: any) => ({ id: d.id, categoryName: d.category_name }));
    },
    staleTime: 300_000,
  });

  const { data: brands } = useQuery({
    queryKey: ['brands-list'],
    queryFn: async () => {
      const { data, error } = await supabase.from('brands').select('id, brand_name');
      if (error) throw error;
      return data.map((d: any) => ({ id: d.id, brandName: d.brand_name }));
    },
    staleTime: 300_000,
  });

  // Product form
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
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
      isActive: true,
      gstRate: 5,
    },
    values: existingProduct ? {
      categoryId: existingProduct.categoryId,
      brandId: existingProduct.brandId,
      modelNumber: existingProduct.modelNumber,
      productName: existingProduct.productName,
      description: existingProduct.description ?? '',
      frameShape: existingProduct.frameShape,
      frameMaterial: existingProduct.frameMaterial ?? '',
      gender: existingProduct.gender ?? 'Unisex',
      isFeatured: existingProduct.isFeatured,
      isActive: existingProduct.isActive ?? true,
      gstRate: existingProduct.gstRate ?? (existingProduct as any).gst_rate ?? 5,
    } : undefined,
  });

  // Variants managed separately (not part of productSchema)
  const [variants, setVariants] = useState<VariantRow[]>([
    { color: '', frameSize: '', sku: '', sellingPrice: 0, mrp: 0, weight: undefined, barcode: '', model3dUrl: '', images: [] },
  ]);

  // Populate variants when editing
  useEffect(() => {
    if (existingProduct && existingProduct.variants?.length) {
      const sorted = [...existingProduct.variants].sort(
        (a: any, b: any) => (a.display_order ?? a.displayOrder ?? 0) - (b.display_order ?? b.displayOrder ?? 0)
      );
      setVariants(
        sorted.map((v: ProductVariant) => ({
          id: v.id,
          color: v.color,
          frameSize: v.frameSize ?? '',
          sku: v.sku,
          sellingPrice: v.sellingPrice,
          mrp: v.mrp,
          weight: v.weight,
          barcode: v.barcode ?? '',
          model3dUrl: v.model3dUrl ?? v.model_3d_url ?? '',
          display_order: (v as any).display_order ?? (v as any).displayOrder ?? 0,
          images: v.images?.map((img: any, i: number) => ({
            id: (img.id && isUuid(img.id)) ? img.id : crypto.randomUUID(),
            imageUrl: img.imageUrl,
            displayOrder: img.displayOrder
          })) || [],
        })),
      );
    }
  }, [existingProduct]);

  // Submit
  const onSubmit = async (data: ProductFormData) => {
    setSubmitError(null);
    // Validate variants
    const invalid = variants.some(
      (v) => !v.color || !v.sku || v.mrp < v.sellingPrice,
    );
    if (invalid) {
      setSubmitError('Check variants: color and SKU are required, MRP must be ≥ selling price.');
      return;
    }

    try {
      let hasFiles = false;
      const cleanVariants = variants.map((v, vIdx) => {
        const cleanImages = v.images?.map((img, iIdx) => {
          const imageId = (img.id && isUuid(img.id)) ? img.id : crypto.randomUUID();
          if (img.file) {
            hasFiles = true;
            return {
              id: imageId,
              imageUrl: `variant_${vIdx}_image_${iIdx}_${img.file.name}`,
              displayOrder: img.displayOrder ?? (iIdx + 1)
            };
          }
          return {
            id: imageId,
            imageUrl: img.imageUrl,
            displayOrder: img.displayOrder ?? (iIdx + 1)
          };
        });
        return {
          ...v,
          model3dUrl: v.model3dUrl?.trim() || null,
          display_order: vIdx,
          images: cleanImages,
        };
      });

      const selectedRate = Number(data.gstRate ?? (data as any).gst_rate ?? 5);
      const payload = {
        ...data,
        gst_rate: selectedRate,
        gstRate: selectedRate,
        variants: cleanVariants
      };
      let finalData: any = payload;

      if (hasFiles) {
        const formData = new FormData();
        formData.append('data', JSON.stringify(payload));
        variants.forEach((v, vIdx) => {
          v.images?.forEach((img, iIdx) => {
            if (img.file) {
              formData.append('images', img.file, `variant_${vIdx}_image_${iIdx}_${img.file.name}`);
            }
          });
        });
        finalData = formData;
      }
      if (isEdit) {
        await apiClient.put(`/products/${id}`, finalData);
      } else {
        await apiClient.post('/products', finalData);
      }
      navigate('/products');
    } catch (err: any) {
      console.error('Backend API error:', err);
      // Try to parse out the details if provided by backend, or fallback
      const errDetails = err?.details || err?.message || 'Failed to save product.';
      setSubmitError(errDetails);
      alert(errDetails);
    }
  };

  // Variant helpers
  const moveVariantUp = (index: number) => {
    if (index === 0) return;
    setVariants((prev) => {
      const next = [...prev];
      const temp = next[index - 1];
      next[index - 1] = next[index];
      next[index] = temp;
      return next;
    });
  };

  const moveVariantDown = (index: number) => {
    if (index === variants.length - 1) return;
    setVariants((prev) => {
      const next = [...prev];
      const temp = next[index + 1];
      next[index + 1] = next[index];
      next[index] = temp;
      return next;
    });
  };

  const addVariant = () => {
    setVariants((prev) => [
      ...prev,
      { color: '', frameSize: '', sku: '', sellingPrice: 0, mrp: 0, weight: undefined, barcode: '', model3dUrl: '', images: [] },
    ]);
  };

  const removeVariant = (index: number) => {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((_, i) => i !== index));
  };

  const updateVariant = (index: number, field: keyof VariantRow, value: string | number | boolean) => {
    setVariants((prev) =>
      prev.map((v, i) =>
        i === index ? { ...v, [field]: value } : v,
      ),
    );
  };

  const handleImageUpload = async (index: number, files: FileList | null) => {
    if (!files || files.length === 0) return;
    
    try {
      const newImages: ImageItem[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const previewUrl = URL.createObjectURL(file);
        newImages.push({ id: crypto.randomUUID(), imageUrl: previewUrl, file });
      }

      setVariants((prev) =>
        prev.map((v, i) =>
          i === index ? { ...v, images: [...(v.images || []), ...newImages] } : v,
        ),
      );
    } catch (error: any) {
      console.error('Image processing failed:', error);
      alert(`Failed to process image: ${error?.message || 'Unknown error'}`);
    }
  };

  // Drag-and-drop reorder handler for a specific variant
  const handleImageDragEnd = (variantIndex: number, event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setVariants((prev) =>
      prev.map((v, i) => {
        if (i !== variantIndex || !v.images) return v;
        const oldIdx = v.images.findIndex((img) => img.id === active.id);
        const newIdx = v.images.findIndex((img) => img.id === over.id);
        if (oldIdx === -1 || newIdx === -1) return v;
        return { ...v, images: arrayMove(v.images, oldIdx, newIdx) };
      })
    );
  };

  const removeImage = (variantIndex: number, imageIndex: number) => {
    setVariants((prev) =>
      prev.map((v, i) => {
        if (i !== variantIndex || !v.images) return v;
        return {
          ...v,
          images: v.images.filter((img, idx) => {
            if (idx === imageIndex && img.file) {
              URL.revokeObjectURL(img.imageUrl);
            }
            return idx !== imageIndex;
          })
        };
      })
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

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-neutral-900 mb-1.5">Category *</label>
              <select
                className={`input ${errors.categoryId ? 'border-error' : ''}`}
                {...register('categoryId', {
                  onChange: (e) => {
                    const selectedCat = categories?.find((c) => c.id === e.target.value);
                    if (selectedCat) {
                      const isSunglasses = selectedCat.categoryName.toLowerCase().includes('sunglass');
                      setValue('gstRate', isSunglasses ? 18 : 5, { shouldDirty: true, shouldValidate: true });
                    }
                  },
                })}
              >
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
            <div>
              <label className="block text-sm font-medium text-neutral-900 mb-1.5">GST Rate (%) *</label>
              <select
                className="input font-medium"
                {...register('gstRate', {
                  valueAsNumber: true,
                })}
              >
                <option value={2.5}>2.5% (1.25% CGST + 1.25% SGST)</option>
                <option value={5}>5% (2.5% CGST + 2.5% SGST — Default for Spectacles / Lenses)</option>
                <option value={9}>9% (4.5% CGST + 4.5% SGST)</option>
                <option value={18}>18% (9% CGST + 9% SGST — Default for Sunglasses / Accessories)</option>
              </select>
              <p className="mt-1 text-xs text-neutral-500">Prices entered on variants will be tax-inclusive with this GST rate.</p>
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

          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" className="rounded border-neutral-300 text-primary focus:ring-primary" {...register('isFeatured')} />
              <span className="text-sm text-neutral-900">Featured product</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" className="rounded border-neutral-300 text-primary focus:ring-primary" {...register('isActive')} />
              <span className="text-sm text-neutral-900">Active (Draft if unchecked)</span>
            </label>
          </div>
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
              💡 Prices are GST-inclusive.
            </p>
          </div>

          <div className="space-y-4">
            {variants.map((variant, index) => (
              <div key={index} className="rounded-lg border border-neutral-300/50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-neutral-600">
                    Variant {index + 1}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveVariantUp(index)}
                      className="px-2 py-1 text-xs font-semibold rounded border border-neutral-300 text-neutral-700 hover:bg-neutral-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      title="Move Up"
                    >
                      ▲ Move Up
                    </button>
                    <button
                      type="button"
                      disabled={index === variants.length - 1}
                      onClick={() => moveVariantDown(index)}
                      className="px-2 py-1 text-xs font-semibold rounded border border-neutral-300 text-neutral-700 hover:bg-neutral-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      title="Move Down"
                    >
                      ▼ Move Down
                    </button>
                    {variants.length > 1 && (
                      <button
                        type="button"
                        className="text-xs text-error hover:underline ml-1"
                        onClick={() => removeVariant(index)}
                      >
                        Remove
                      </button>
                    )}
                  </div>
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
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-neutral-600">
                      3D Model URL (.glb) <span className="text-neutral-600/50">(optional — enables 360° View &amp; Virtual Try-On)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => navigate('/models-3d')}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Manage in 3D Models →
                    </button>
                  </div>
                  <input
                    type="url"
                    className="input text-sm font-mono"
                    value={variant.model3dUrl ?? ''}
                    onChange={(e) => updateVariant(index, 'model3dUrl', e.target.value)}
                    placeholder="https://assets.secondeye.in/models/frame-blue.glb"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-neutral-600 mb-1">Images</label>
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center gap-3">
                        <input
                          type="file"
                          multiple
                          accept="image/*"
                          className="input text-sm p-1"
                          onChange={(e) => handleImageUpload(index, e.target.files)}
                        />
                        {variant.isUploading && <span className="text-xs text-primary animate-pulse">Uploading...</span>}
                      </div>
                      
                      {variant.images && variant.images.length > 0 && (
                        <DndContext
                          sensors={dndSensors}
                          collisionDetection={closestCenter}
                          onDragEnd={(e: DragEndEvent) => handleImageDragEnd(index, e)}
                        >
                          <SortableContext items={variant.images.map((img) => img.id)} strategy={rectSortingStrategy}>
                            <div className="flex flex-wrap gap-2 mt-2">
                              {variant.images.map((img, imgIdx) => (
                                <SortableImageItem
                                  key={img.id}
                                  img={img}
                                  imgIdx={imgIdx}
                                  onRemove={() => removeImage(index, imgIdx)}
                                />
                              ))}
                            </div>
                          </SortableContext>
                        </DndContext>
                      )}
                    </div>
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
                    Display: {formatCurrencyINR(variant.sellingPrice)} (GST-inclusive)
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
            disabled={isSubmitting}
          >
            {isSubmitting ? (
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
