import { useState, useEffect } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import type { Category } from '@secondeye/types';
import { apiClient } from '../lib/api-client';
import ProductCard from '../components/product/ProductCard';
import { mapToUIProduct } from '../lib/mappers';

interface ProductListResponse {
  products: import('@secondeye/types').Product[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

const CATEGORY_SECTIONS = [
  {
    title: "Eyeglasses",
    items: [
      { id: "men-eye", label: "Men", imgSrc: "/assets/categories/men-eyeglasses.jpg", link: "/products?category=Eyeglasses&gender=Men" },
      { id: "women-eye", label: "Women", imgSrc: "/assets/categories/women-eyeglasses.jpg", link: "/products?category=Eyeglasses&gender=Women" },
      { id: "kids-eye", label: "Kids", imgSrc: "/assets/categories/children-eyeglasses.jpg", link: "/products?category=Eyeglasses&gender=Kids" },
    ]
  },
  {
    title: "Sunglasses",
    items: [
      { id: "men-sun", label: "Men", imgSrc: "/assets/categories/men-sunglasses.jpg", link: "/products?category=Sunglasses&gender=Men" },
      { id: "women-sun", label: "Women", imgSrc: "/assets/categories/women-sunglasses.jpg", link: "/products?category=Sunglasses&gender=Women" },
      { id: "kids-sun", label: "Kids", imgSrc: "/assets/categories/children-sunglasses.jpg", link: "/products?category=Sunglasses&gender=Kids" },
    ]
  },
  {
    title: "Computer Glasses",
    items: [
      { id: "men-comp", label: "Men", imgSrc: "/assets/categories/men-computerglasses.jpg", link: "/products?category=Computer%20Glasses&gender=Men" },
      { id: "women-comp", label: "Women", imgSrc: "/assets/categories/women-computerglasses.jpg", link: "/products?category=Computer%20Glasses&gender=Women" },
      { id: "kids-comp", label: "Kids", imgSrc: "/assets/categories/children-computerglasses.jpg", link: "/products?category=Computer%20Glasses&gender=Kids" },
    ]
  }
];

const HERO_IMAGES = ['/glasses-1.png', '/glasses-2.png', '/glasses-3.png'];

export default function Home() {
  const { data: featured, isLoading: featuredLoading } = useQuery({
    queryKey: ['products', 'featured'],
    queryFn: () => apiClient.get<ProductListResponse>('/products?featured=true&limit=8'),
    staleTime: 60_000,
  });

  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setActiveIndex((current) => (current + 1) % HERO_IMAGES.length);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen">
      {/* ---- Hero Banner ---- */}
      <section className="w-full min-h-[60vh] lg:min-h-[80vh] bg-[#5A0A2B] grid grid-cols-1 lg:grid-cols-12 items-stretch overflow-hidden">
        
        {/* Left Column (Compact Text Section) */}
        <div className="lg:col-span-4 h-full flex flex-col items-start justify-center space-y-5 z-10 relative bg-black/20 backdrop-blur-md px-6 lg:px-16 py-12 border-r border-white/10">
          <p className="text-[#D4AF37] font-bold text-xs tracking-widest uppercase">SECONDEYE OPTICALS</p>
          <h1 className="text-white font-serif text-3xl sm:text-4xl lg:text-5xl font-medium leading-tight">Premium Eyewear for every Eye</h1>
          <p className="text-gray-200 text-sm sm:text-base leading-relaxed">Browse eyeglasses, sunglasses, and computer glasses across all three branches, or let our Face Shape AI find your perfect match in seconds.</p>
          <div className="flex flex-col sm:flex-row gap-3 w-full">
            <Link to="/products" className="bg-black/30 hover:bg-black/50 text-white text-xs font-bold uppercase tracking-wider py-3 px-5 rounded transition-colors text-center">SHOP ALL FRAMES</Link>
            <Link to="/face-shape-ai" className="bg-white hover:bg-gray-100 text-[#5A0A2B] text-xs font-bold uppercase tracking-wider py-3 px-5 rounded transition-colors text-center">TRY FACE SHAPE AI</Link>
          </div>
        </div>

        {/* Right Column (Expanded 3D Carousel) */}
        <div 
          className="lg:col-span-8 h-[45vh] sm:h-[55vh] lg:h-full relative flex items-center justify-center w-full"
          style={{ perspective: '1200px', transformStyle: 'preserve-3d' }}
        >
          {HERO_IMAGES.map((src, i) => {
            const diff = (i - activeIndex + HERO_IMAGES.length) % HERO_IMAGES.length;

            let inlineStyle = { transform: 'translateX(0%) scale(0.5) rotateY(0deg)', zIndex: 0, opacity: 0, filter: 'blur(10px)' };
            
            if (diff === 0) {
              inlineStyle = { transform: 'translateX(0%) scale(1) rotateY(0deg)', zIndex: 30, opacity: 1, filter: 'blur(0px)' };
            } else if (diff === HERO_IMAGES.length - 1) {
              inlineStyle = { transform: 'translateX(-50%) scale(0.8) rotateY(35deg)', zIndex: 20, opacity: 0.4, filter: 'blur(4px)' };
            } else if (diff === 1) {
              inlineStyle = { transform: 'translateX(50%) scale(0.8) rotateY(-35deg)', zIndex: 20, opacity: 0.4, filter: 'blur(4px)' };
            }

            return (
              <div
                key={src}
                className="absolute w-[70%] max-w-[800px] aspect-[16/9] transition-all duration-700 ease-in-out shadow-2xl rounded-2xl overflow-hidden cursor-pointer"
                style={inlineStyle}
                onClick={() => setActiveIndex(i)}
              >
                <img src={src} alt={`Slide ${i + 1}`} className="w-full h-full object-cover" />
              </div>
            );
          })}
        </div>
      </section>

      {/* ---- Shop by Category & Gender ---- */}
      <section className="mx-auto max-w-6xl px-4 py-16 lg:px-8">
        <div className="space-y-16">
          {CATEGORY_SECTIONS.map((section) => (
            <div key={section.title}>
              <h2 className="font-display text-3xl font-bold text-gray-900 mb-6 capitalize">
                {section.title}
              </h2>

              {/* Changed to a 3-column grid to match your 3 images per category */}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {section.items.map((item) => (
                  <Link
                    key={item.id}
                    to={item.link}
                    className="group relative block aspect-[4/3] overflow-hidden rounded-2xl bg-neutral-200 transition-transform duration-300 hover:-translate-y-1 hover:shadow-lg"
                  >
                    <img
                      src={item.imgSrc}
                      alt={`${item.label} ${section.title}`}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent opacity-80 group-hover:opacity-100 transition-opacity duration-300" />
                    <div className="absolute bottom-6 left-6">
                      <span className="text-xl font-bold text-white tracking-wide">{item.label}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ---- Promo Banner ---- */}
      <div className="w-full my-16 block">
        <img src="/promo-banner.png" alt="Promotional Banner" className="w-full h-auto object-cover block" />
      </div>

      {/* ---- Featured Frames ---- */}
      <section className="bg-white border-y border-gray-100 py-16">
        <div className="mx-auto max-w-[1440px] px-4 lg:px-8">
          <div className="flex items-baseline justify-between mb-8">
            <h2 className="font-display text-3xl font-bold text-gray-900 mb-4">Featured Frames</h2>
            <Link to="/products?featured=true" className="text-sm font-bold text-[#3D0324] hover:underline">
              VIEW ALL
            </Link>
          </div>

          {featuredLoading && (
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-80 rounded-xl animate-pulse bg-gray-100" />
              ))}
            </div>
          )}

          {!featuredLoading && featured && featured.products.length > 0 && (
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
              {featured.products.map((product) => (
                <ProductCard key={product.id} product={mapToUIProduct(product)} />
              ))}
            </div>
          )}

          {!featuredLoading && (!featured || featured.products.length === 0) && (
            <p className="text-gray-500 max-w-2xl">
              No featured frames yet — mark some products as featured from the admin portal.
            </p>
          )}
        </div>
      </section>

      {/* ---- Promo strip: AI + Eye Test + Stores ---- */}
      <section className="mx-auto max-w-[1440px] px-4 py-16 lg:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          <Link to="/face-shape-ai" className="group relative bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden min-h-[250px] flex items-center transition-shadow duration-300 hover:shadow-md">
            <div className="absolute right-0 top-0 bottom-0 w-[65%] h-full z-0">
              <img src="/face-shape-ai.png" alt="Face Shape AI" className="w-full h-full object-cover object-right" />
            </div>
            <div className="relative z-10 w-1/2 p-8 sm:w-[60%] flex flex-col justify-center bg-gradient-to-r from-white via-white/80 to-transparent backdrop-blur-[2px]">
              <div className="flex flex-col gap-3">
                <h3 className="font-serif text-2xl font-semibold text-[#5A0A2B] tracking-tight group-hover:text-[#3D0324] transition-colors">Face Shape AI</h3>
                <p className="font-sans text-sm text-gray-800 leading-relaxed">
                  Scan your face shape and get frame recommendations tailored to you.
                </p>
              </div>
              <div className="mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-50 text-gray-900 transition-colors group-hover:bg-[#3D0324] group-hover:text-white">
                <ArrowRight className="h-5 w-5" />
              </div>
            </div>
          </Link>
          <Link to="/eye-test-request" className="group relative bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden min-h-[250px] flex items-center transition-shadow duration-300 hover:shadow-md">
            <div className="absolute right-0 top-0 bottom-0 w-[65%] h-full z-0">
              <img src="/eye-test.png" alt="Eye Test" className="w-full h-full object-cover object-right" />
            </div>
            <div className="relative z-10 w-1/2 p-8 sm:w-[60%] flex flex-col justify-center bg-gradient-to-r from-white via-white/80 to-transparent backdrop-blur-[2px]">
              <div className="flex flex-col gap-3">
                <h3 className="font-serif text-2xl font-semibold text-[#5A0A2B] tracking-tight group-hover:text-[#3D0324] transition-colors">Request Eye Test</h3>
                <p className="font-sans text-sm text-gray-800 leading-relaxed">
                  Tell us a preferred branch and time — our team will call to confirm.
                </p>
              </div>
              <div className="mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-50 text-gray-900 transition-colors group-hover:bg-[#3D0324] group-hover:text-white">
                <ArrowRight className="h-5 w-5" />
              </div>
            </div>
          </Link>
          <Link to="/stores" className="group relative bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden min-h-[250px] flex items-center transition-shadow duration-300 hover:shadow-md">
            <div className="absolute right-0 top-0 bottom-0 w-[65%] h-full z-0">
              <img src="/storefront.png" alt="Storefront" className="w-full h-full object-cover object-right" />
            </div>
            <div className="relative z-10 w-1/2 p-8 sm:w-[60%] flex flex-col justify-center bg-gradient-to-r from-white via-white/80 to-transparent backdrop-blur-[2px]">
              <div className="flex flex-col gap-3">
                <h3 className="font-serif text-2xl font-semibold text-[#5A0A2B] tracking-tight group-hover:text-[#3D0324] transition-colors">Visit a Branch</h3>
                <p className="font-sans text-sm text-gray-800 leading-relaxed">
                  Three branches across the city, ready for a fitting or a quick repair.
                </p>
              </div>
              <div className="mt-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-50 text-gray-900 transition-colors group-hover:bg-[#3D0324] group-hover:text-white">
                <ArrowRight className="h-5 w-5" />
              </div>
            </div>
          </Link>
        </div>
      </section>
      {/* ---- Pre-Footer Banner ---- */}
      <div className="w-full mt-12">
        <img src="/pre-footer-banner.png" alt="Promotional Banner" className="w-full h-[250px] sm:h-[350px] md:h-[450px] object-cover object-center block" />
      </div>

    </div>
  );
}