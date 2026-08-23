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
    <div className="bg-cream-light min-h-screen">
      {/* ---- Lenskart-style Hero Banner ---- */}
      <section className="bg-primary">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center text-center gap-6 px-4 py-20 lg:px-8 lg:py-28">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-secondary-light">
            SecondEye Opticals
          </p>
          <h1 className="max-w-3xl font-display text-4xl leading-tight text-cream-light lg:text-6xl">
            Eyewear that fits your face — and your life.
          </h1>
          <p className="max-w-xl text-lg text-cream-light/90 font-light">
            Browse eyeglasses, sunglasses, and computer glasses across all three branches, or let
            our Face Shape AI find your perfect match in seconds.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-4">
            <Link to="/products" className="rounded-md bg-cream-light px-8 py-3.5 text-sm font-bold tracking-wide text-primary shadow-sm hover:bg-cream-hover transition-colors">
              SHOP ALL FRAMES
            </Link>
            <Link
              to="/face-shape-ai"
              className="rounded-md border border-cream-light/30 bg-transparent px-8 py-3.5 text-sm font-bold tracking-wide text-cream-light hover:bg-white/10 transition-colors"
            >
              TRY FACE SHAPE AI
            </Link>
          </div>
        </div>
      </section>

      {/* ---- Top Categories (Lenskart Style) ---- */}
      <section className="mx-auto max-w-[1440px] px-4 py-16 lg:px-8">
        <h2 className="font-display text-2xl font-bold text-primary mb-8">Top Categories</h2>

        {categoriesLoading && (
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex flex-col items-center gap-3">
                <div className="h-32 w-full rounded-2xl animate-pulse bg-neutral-300/40" />
                <div className="h-4 w-20 animate-pulse bg-neutral-300/40 rounded" />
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
                <div className="aspect-[4/3] w-full rounded-2xl bg-cream-surface flex items-center justify-center p-4 transition-transform duration-300 group-hover:-translate-y-1 shadow-sm border border-cream-border">
                  <span className="font-display text-lg font-bold text-primary text-center">
                    {category.categoryName}
                  </span>
                </div>
                <span className="text-sm font-bold text-neutral-600 group-hover:text-primary transition-colors">
                  {category.categoryName}
                </span>
              </Link>
            ))}
          </div>
        )}

        {!categoriesLoading && (!categories || categories.length === 0) && (
          <p className="text-sm text-neutral-600">Categories are being set up — check back soon.</p>
        )}
      </section>

      {/* ---- Featured frames ---- */}
      <section className="bg-cream-surface border-y border-cream-border py-16">
        <div className="mx-auto max-w-[1440px] px-4 lg:px-8">
          <div className="flex items-baseline justify-between mb-8">
            <h2 className="font-display text-2xl font-bold text-primary">Featured Frames</h2>
            <Link to="/products" className="text-sm font-bold text-secondary-dark hover:text-primary hover:underline transition-all">
              VIEW ALL
            </Link>
          </div>

          {featuredLoading && (
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-80 rounded-xl animate-pulse bg-neutral-300/30" />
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
            <p className="text-sm text-neutral-600">
              No featured frames yet — mark some products as featured from the admin portal.
            </p>
          )}
        </div>
      </section>

      {/* ---- Promo strip: AI + Eye Test + Stores ---- */}
      <section className="mx-auto max-w-[1440px] px-4 py-16 lg:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          <Link to="/face-shape-ai" className="group rounded-2xl bg-cream-surface p-8 transition-shadow duration-300 hover:shadow-md border border-cream-border">
            <h3 className="font-display text-xl font-bold text-primary group-hover:text-secondary-dark transition-colors">Face Shape AI</h3>
            <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
              Scan your face shape and get frame recommendations tailored to you.
            </p>
          </Link>
          <Link to="/eye-test-request" className="group rounded-2xl bg-cream-surface p-8 transition-shadow duration-300 hover:shadow-md border border-cream-border">
            <h3 className="font-display text-xl font-bold text-primary group-hover:text-secondary-dark transition-colors">Request an Eye Test</h3>
            <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
              Tell us a preferred branch and time — our team will call to confirm.
            </p>
          </Link>
          <Link to="/stores" className="group rounded-2xl bg-cream-surface p-8 transition-shadow duration-300 hover:shadow-md border border-cream-border">
            <h3 className="font-display text-xl font-bold text-primary group-hover:text-secondary-dark transition-colors">Visit a Branch</h3>
            <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
              Three branches across the city, ready for a fitting or a quick repair.
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
}