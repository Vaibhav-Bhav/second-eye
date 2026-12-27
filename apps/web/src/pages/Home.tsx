import { useState, useEffect } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';

interface CategoryItem {
  id: string;
  label: string;
  imgSrc: string;
  link?: string;
}

interface EditorialBanner {
  title: string;
  subtitle: string;
  imgSrc: string;
  alt: string;
  link: string;
  cta: string;
}

const EYEGLASSES_ITEMS: CategoryItem[] = [
  { id: "men-eye", label: "Men", imgSrc: "/assets/categories/men-eyeglasses.jpg", link: "/products?category=Eyeglasses&gender=Men" },
  { id: "women-eye", label: "Women", imgSrc: "/assets/categories/women-eyeglasses.jpg", link: "/products?category=Eyeglasses&gender=Women" },
  { id: "kids-eye", label: "Kids", imgSrc: "/assets/categories/children-eyeglasses.jpg", link: "/products?category=Eyeglasses&gender=Kids" },
];

const EDITORIAL_CATEGORIES: EditorialBanner[] = [
  {
    title: "Computer Lens",
    subtitle: "Blue-light blocking lenses crafted for long screen days with ultra-low reflection clarity.",
    imgSrc: "/images/categories/computer-lens.jpg",
    alt: "Minimalist blue-light blocking computer glasses on a modern workspace desk",
    link: "/products?category=Computer%20Glasses",
    cta: "Explore Computer Lens",
  },
  {
    title: "Sunglasses",
    subtitle: "Architectural UV400 dark-tinted silhouettes built for glare-free outdoor vision.",
    imgSrc: "/images/categories/sunglasses.jpg",
    alt: "Dark-tinted UV sunglasses in soft architectural studio lighting",
    link: "/products?category=Sunglasses",
    cta: "Explore Sunglasses",
  },
  {
    title: "Contact Lens",
    subtitle: "Breathable, crystal-clear optical comfort engineered for all-day hydration.",
    imgSrc: "/images/categories/contact-lens.jpg",
    alt: "Clear optical contact lenses with minimalist studio hydration aesthetics",
    link: "/products",
    cta: "Explore Eyewear",
  },
];

const HERO_IMAGES = ['/glasses-1.png', '/glasses-2.png', '/glasses-3.png'];

export default function Home() {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setActiveIndex((current) => (current + 1) % HERO_IMAGES.length);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden">
      {/* ---- Hero Banner ---- */}
      <section className="w-full min-h-[46vh] sm:min-h-[54vh] lg:min-h-[80vh] bg-[#5A0A2B] flex flex-col lg:grid lg:grid-cols-12 items-stretch overflow-hidden relative">

        {/* Left Column (Hidden on Mobile, Visible on Desktop) */}
        <div className="hidden lg:flex lg:col-span-4 h-full flex-col items-start justify-center space-y-6 z-20 relative bg-black/40 backdrop-blur-md px-10 lg:px-14 py-12 lg:py-16 border-r border-white/10 text-left">
          <p className="text-[#D4AF37] font-bold text-xs tracking-widest uppercase">
            SECONDEYE OPTICALS
          </p>
          <h1 className="text-white font-serif text-3xl lg:text-5xl font-medium leading-tight">
            Premium Eyewear for every Eye
          </h1>
          <p className="text-gray-200 text-sm lg:text-base leading-relaxed max-w-md">
            Browse eyeglasses, sunglasses, and computer glasses across all three branches, or let our Face Shape AI find your perfect match in seconds.
          </p>
          <div className="flex flex-row gap-3 w-full justify-start pt-2">
            <Link className="bg-black/40 hover:bg-black/60 text-white text-xs font-bold uppercase tracking-wider py-3 px-5 rounded-lg border border-white/10 transition-colors text-center" to="/products">
              SHOP ALL FRAMES
            </Link>
            <Link className="bg-white hover:bg-gray-100 text-[#5A0A2B] text-xs font-bold uppercase tracking-wider py-3 px-5 rounded-lg transition-colors text-center shadow-md font-semibold" to="/face-shape-ai">
              TRY FACE SHAPE AI
            </Link>
          </div>
        </div>

        {/* Right Column (Expanded 3D Carousel) */}
        <div
          className="lg:col-span-8 h-[46vh] sm:h-[54vh] lg:h-full relative flex items-center justify-center w-full max-w-full overflow-hidden lg:overflow-visible py-4 lg:py-0"
          style={{ perspective: '1200px', transformStyle: 'preserve-3d' }}
        >
          {HERO_IMAGES.map((src, i) => {
            const diff = (i - activeIndex + HERO_IMAGES.length) % HERO_IMAGES.length;

            let inlineStyle: React.CSSProperties = {
              transform: 'translateX(0%) scale(0.5) rotateY(0deg)',
              zIndex: 0,
              opacity: 0,
              filter: 'blur(10px)'
            };

            if (diff === 0) {
              inlineStyle = {
                transform: 'translateX(0%) scale(1) rotateY(0deg)',
                zIndex: 30,
                opacity: 1,
                filter: 'blur(0px)'
              };
            } else if (diff === HERO_IMAGES.length - 1) {
              inlineStyle = {
                transform: 'translateX(-50%) scale(0.8) rotateY(35deg)',
                zIndex: 20,
                opacity: 0.4,
                filter: 'blur(4px)'
              };
            } else if (diff === 1) {
              inlineStyle = {
                transform: 'translateX(50%) scale(0.8) rotateY(-35deg)',
                zIndex: 20,
                opacity: 0.4,
                filter: 'blur(4px)'
              };
            }

            return (
              <div
                key={src}
                className="absolute w-[75%] sm:w-[70%] max-w-[800px] aspect-[16/9] transition-all duration-700 ease-in-out shadow-2xl rounded-2xl overflow-hidden cursor-pointer"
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
      <section className="mx-auto max-w-6xl px-0 md:px-6 lg:px-8 py-10 md:py-16">
        <div className="space-y-12 md:space-y-16">
          {/* 1. Eyeglasses Category Section */}
          <div>
            <div className="flex items-center gap-3 mb-4 md:mb-6 px-4 md:px-0">
              <h2 className="font-display text-2xl md:text-3xl font-bold text-gray-900 capitalize">
                Eyeglasses
              </h2>
            </div>
            <div className="grid grid-cols-3 md:grid-cols-3 gap-2.5 md:gap-6 px-4 md:px-0">
              {EYEGLASSES_ITEMS.map((item) => (
                <Link
                  key={item.id}
                  to={item.link || '/products'}
                  className="aspect-[3/4] rounded-xl md:rounded-2xl overflow-hidden relative group cursor-pointer shadow-sm block bg-neutral-200 transition-transform duration-300 hover:-translate-y-1 hover:shadow-lg"
                >
                  <img
                    src={item.imgSrc}
                    alt={`${item.label} Eyeglasses`}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                  <div className="absolute bottom-2 left-2 md:bottom-4 md:left-4">
                    <span className="text-white text-xs md:text-lg font-bold tracking-wide">{item.label}</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* 2. Editorial Category Banners: Computer Lens, Sunglasses, Contact Lens */}
          {EDITORIAL_CATEGORIES.map((category) => (
            <div key={category.title} className="px-4 md:px-0">
              <div className="text-center mb-6 md:mb-8">
                <h2 className="font-display text-2xl md:text-3xl font-bold tracking-wide text-[#3B0B24]">
                  {category.title}
                </h2>
                <div className="mx-auto mt-2 h-0.5 w-12 bg-gradient-to-r from-transparent via-[#3B0B24]/40 to-transparent" />
              </div>
              <Link
                to={category.link}
                className="group relative mx-auto block max-w-5xl aspect-[16/9] md:aspect-[21/9] rounded-2xl overflow-hidden shadow-md border border-neutral-200/80 bg-[#F7F4F0] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl"
              >
                <img
                  src={category.imgSrc}
                  alt={category.alt}
                  className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent md:bg-gradient-to-r md:from-black/65 md:via-black/25 md:to-transparent" />
                <div className="absolute inset-x-0 bottom-0 md:inset-y-0 md:right-auto md:max-w-md p-5 md:p-10 flex flex-col justify-end md:justify-center">
                  <span className="text-[10px] md:text-xs font-bold uppercase tracking-[0.2em] text-[#E6C875] mb-1.5">
                    SecondEye Collection
                  </span>
                  <h3 className="font-serif text-xl md:text-3xl font-medium text-white leading-tight">
                    {category.title}
                  </h3>
                  <p className="hidden sm:block mt-2 text-xs md:text-sm text-white/85 leading-relaxed">
                    {category.subtitle}
                  </p>
                  <span className="mt-3 md:mt-5 inline-flex items-center gap-2 text-xs md:text-sm font-bold text-white tracking-wide">
                    {category.cta}
                    <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
                  </span>
                </div>
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* ---- Promo strip: AI + Eye Test + Stores ---- */}
      <section className="mx-auto max-w-[1440px] px-4 py-8 md:py-16 lg:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          <Link to="/face-shape-ai" className="group relative bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden min-h-[220px] md:min-h-[250px] flex items-center transition-shadow duration-300 hover:shadow-md">
            <div className="absolute right-0 top-0 bottom-0 w-[55%] sm:w-[65%] h-full z-0">
              <img src="/face-shape-ai.png" alt="Face Shape AI" className="w-full h-full object-cover object-right" />
            </div>
            <div className="relative z-10 w-3/5 sm:w-[60%] p-5 sm:p-8 flex flex-col justify-center bg-gradient-to-r from-white via-white/85 to-transparent backdrop-blur-[2px]">
              <div className="flex flex-col gap-2 sm:gap-3">
                <h3 className="font-serif text-xl sm:text-2xl font-semibold text-[#5A0A2B] tracking-tight group-hover:text-[#3D0324] transition-colors">Face Shape AI</h3>
                <p className="font-sans text-xs sm:text-sm text-gray-800 leading-relaxed">
                  Scan your face shape and get frame recommendations tailored to you.
                </p>
              </div>
              <div className="mt-3 flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full bg-gray-50 text-gray-900 transition-colors group-hover:bg-[#3D0324] group-hover:text-white">
                <ArrowRight className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
            </div>
          </Link>
          <Link to="/eye-test-request" className="group relative bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden min-h-[220px] md:min-h-[250px] flex items-center transition-shadow duration-300 hover:shadow-md">
            <div className="absolute right-0 top-0 bottom-0 w-[55%] sm:w-[65%] h-full z-0">
              <img src="/eye-test.png" alt="Eye Test" className="w-full h-full object-cover object-right" />
            </div>
            <div className="relative z-10 w-3/5 sm:w-[60%] p-5 sm:p-8 flex flex-col justify-center bg-gradient-to-r from-white via-white/85 to-transparent backdrop-blur-[2px]">
              <div className="flex flex-col gap-2 sm:gap-3">
                <h3 className="font-serif text-xl sm:text-2xl font-semibold text-[#5A0A2B] tracking-tight group-hover:text-[#3D0324] transition-colors">Request Eye Test</h3>
                <p className="font-sans text-xs sm:text-sm text-gray-800 leading-relaxed">
                  Tell us a preferred branch and time — our team will call to confirm.
                </p>
              </div>
              <div className="mt-3 flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full bg-gray-50 text-gray-900 transition-colors group-hover:bg-[#3D0324] group-hover:text-white">
                <ArrowRight className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
            </div>
          </Link>
          <Link to="/stores" className="group relative bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden min-h-[220px] md:min-h-[250px] flex items-center transition-shadow duration-300 hover:shadow-md">
            <div className="absolute right-0 top-0 bottom-0 w-[55%] sm:w-[65%] h-full z-0">
              <img src="/storefront.png" alt="Storefront" className="w-full h-full object-cover object-right" />
            </div>
            <div className="relative z-10 w-3/5 sm:w-[60%] p-5 sm:p-8 flex flex-col justify-center bg-gradient-to-r from-white via-white/85 to-transparent backdrop-blur-[2px]">
              <div className="flex flex-col gap-2 sm:gap-3">
                <h3 className="font-serif text-xl sm:text-2xl font-semibold text-[#5A0A2B] tracking-tight group-hover:text-[#3D0324] transition-colors">Visit a Branch</h3>
                <p className="font-sans text-xs sm:text-sm text-gray-800 leading-relaxed">
                  Three branches across the city, ready for a fitting or a quick repair.
                </p>
              </div>
              <div className="mt-3 flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full bg-gray-50 text-gray-900 transition-colors group-hover:bg-[#3D0324] group-hover:text-white">
                <ArrowRight className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
            </div>
          </Link>
        </div>
      </section>
      {/* ---- Pre-Footer Banner ---- */}
      <div className="w-full max-w-full overflow-hidden mt-8 md:mt-12">
        <img src="/pre-footer-banner.png" alt="Promotional Banner" className="w-full h-[220px] sm:h-[350px] md:h-[450px] object-cover object-center block" />
      </div>

    </div>
  );
}