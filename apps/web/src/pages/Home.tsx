import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { Category } from '@secondeye/types';
import { apiClient } from '../lib/api-client';
import ProductCard from '../components/product/ProductCard';

interface ProductListResponse {
  products: import('@secondeye/types').Product[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export default function Home() {
  const { data: categories, isLoading: categoriesLoading } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiClient.get<Category[]>('/categories'),
    staleTime: 300_000,
  });

  const { data: featured, isLoading: featuredLoading } = useQuery({
    queryKey: ['products', 'featured'],
    queryFn: () => apiClient.get<ProductListResponse>('/products?featured=true&limit=8'),
    staleTime: 60_000,
  });

  return (
    <div className="bg-[#F5F2E8] min-h-screen">
      {/* ---- Hero Banner ---- */}
      <section className="bg-[#3B062C]">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center text-center gap-6 px-4 py-20 lg:px-8 lg:py-28">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
            SecondEye Opticals
          </p>
          <h1 className="max-w-3xl font-display text-4xl leading-tight text-[#F5F2E8] lg:text-6xl">
            Eyewear that fits your face — and your life.
          </h1>
          <p className="max-w-xl text-lg text-[#F5F2E8]/80 font-light">
            Browse eyeglasses, sunglasses, and computer glasses across all three branches, or let
            our Face Shape AI find your perfect match in seconds.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-4">
            {/* Primary CTA — Gold bg, Slate text on hover */}
            <Link
              to="/products"
              className="rounded-md bg-[#D4AF37] px-8 py-3.5 text-sm font-bold tracking-wide text-[#3B062C] shadow-sm hover:bg-[#B8962A] hover:text-[#3A4A52] transition-colors"
            >
              SHOP ALL FRAMES
            </Link>
            <Link
              to="/face-shape-ai"
              className="rounded-md border border-[#F5F2E8]/30 bg-transparent px-8 py-3.5 text-sm font-bold tracking-wide text-[#F5F2E8] hover:bg-white/10 transition-colors"
            >
              TRY FACE SHAPE AI
            </Link>
          </div>
        </div>
      </section>

      {/* ---- Top Categories ---- */}
      <section className="mx-auto max-w-[1440px] px-4 py-16 lg:px-8">
        <h2 className="font-display text-2xl font-bold text-[#3A4A52] mb-8">Top Categories</h2>

        {categoriesLoading && (
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex flex-col items-center gap-3">
                <div className="h-32 w-full rounded-2xl animate-pulse bg-[#3A4A52]/10" />
                <div className="h-4 w-20 animate-pulse bg-[#3A4A52]/10 rounded" />
              </div>
            ))}
          </div>
        )}

        {!categoriesLoading && categories && categories.length > 0 && (
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {categories.map((category) => (
              <Link
                key={category.id}
                to={`/products?category=${category.id}`}
                className="group flex flex-col items-center gap-4"
              >
                {/* Category Icon Container */}
                <div className="aspect-[4/3] w-full rounded-2xl bg-[#F5F2E8] flex items-center justify-center p-4 transition-transform duration-300 group-hover:-translate-y-1 shadow-sm border border-[#3A4A52]/20">
                  <span className="font-display text-lg font-bold text-[#3A4A52] text-center">
                    {category.categoryName}
                  </span>
                </div>
                <span className="text-sm font-bold text-[#3A4A52]/70 group-hover:text-[#3B062C] transition-colors">
                  {category.categoryName}
                </span>
              </Link>
            ))}
          </div>
        )}

        {!categoriesLoading && (!categories || categories.length === 0) && (
          <p className="text-sm text-[#3A4A52]/60">Categories are being set up — check back soon.</p>
        )}
      </section>

      {/* ---- Featured Frames ---- */}
      <section className="bg-[#EAE6D6] border-y border-[#3A4A52]/15 py-16">
        <div className="mx-auto max-w-[1440px] px-4 lg:px-8">
          <div className="flex items-baseline justify-between mb-8">
            <h2 className="font-display text-2xl font-bold text-[#3A4A52]">Featured Frames</h2>
            <Link to="/products" className="text-sm font-bold text-[#B8962A] hover:text-[#3B062C] hover:underline transition-all">
              VIEW ALL
            </Link>
          </div>

          {featuredLoading && (
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-80 rounded-xl animate-pulse bg-[#3A4A52]/10" />
              ))}
            </div>
          )}

          {!featuredLoading && featured && featured.products.length > 0 && (
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
              {featured.products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}

          {!featuredLoading && (!featured || featured.products.length === 0) && (
            <p className="text-sm text-[#3A4A52]/60">
              No featured frames yet — mark some products as featured from the admin portal.
            </p>
          )}
        </div>
      </section>

      {/* ---- Promo strip: AI + Eye Test + Stores ---- */}
      <section className="mx-auto max-w-[1440px] px-4 py-16 lg:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          <Link to="/face-shape-ai" className="group rounded-2xl bg-[#F5F2E8] p-8 transition-shadow duration-300 hover:shadow-md border border-[#3A4A52]/20">
            <h3 className="font-display text-xl font-bold text-[#3A4A52] group-hover:text-[#3B062C] transition-colors">Face Shape AI</h3>
            <p className="mt-3 text-sm text-[#3A4A52]/70 leading-relaxed">
              Scan your face shape and get frame recommendations tailored to you.
            </p>
          </Link>
          <Link to="/eye-test-request" className="group rounded-2xl bg-[#F5F2E8] p-8 transition-shadow duration-300 hover:shadow-md border border-[#3A4A52]/20">
            <h3 className="font-display text-xl font-bold text-[#3A4A52] group-hover:text-[#3B062C] transition-colors">Request an Eye Test</h3>
            <p className="mt-3 text-sm text-[#3A4A52]/70 leading-relaxed">
              Tell us a preferred branch and time — our team will call to confirm.
            </p>
          </Link>
          <Link to="/stores" className="group rounded-2xl bg-[#F5F2E8] p-8 transition-shadow duration-300 hover:shadow-md border border-[#3A4A52]/20">
            <h3 className="font-display text-xl font-bold text-[#3A4A52] group-hover:text-[#3B062C] transition-colors">Visit a Branch</h3>
            <p className="mt-3 text-sm text-[#3A4A52]/70 leading-relaxed">
              Three branches across the city, ready for a fitting or a quick repair.
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
}