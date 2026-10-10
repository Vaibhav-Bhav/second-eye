import { useState, useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../../contexts/AuthContext';
import { useCart } from '../../contexts/CartContext';
import { useQuery } from '@tanstack/react-query';
import { Menu as MenuIcon, Heart as HeartIcon, ShoppingBag as ShoppingBagIcon, User as UserIcon, LogOut as LogOutIcon, Search } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { apiClient } from '../../lib/api-client';
import { CompareModal } from '../compare/CompareModal';

/* ------------------------------------------------------------------ */
/* SVG icon helpers — inline to avoid adding a dependency               */
/* ------------------------------------------------------------------ */

function Icon({ d, className = '' }: { d: string; className?: string }) {
  return (
    <svg
      className={`h-5 w-5 shrink-0 ${className}`}
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}

const icons = {
  menu: 'M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5',
  close: 'M6 18L18 6M6 6l12 12',
  search: 'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z',
  cart: 'M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z',
  heart: 'M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z',
  user: 'M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z',
  logout: 'M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9',
};

/* ------------------------------------------------------------------ */
/* Navigation config                                                  */
/* ------------------------------------------------------------------ */

interface NavItem {
  label: string;
  to: string;
  badge?: string;
}

const navItems: NavItem[] = [
  { label: 'ESSENTIAL', to: '/products?brand=Specs+Air' },
  { label: 'PREMIUM', to: '/products?brand=Second+Eye' },
  { label: 'EXCLUSIVE', to: '/products?brand=MUBA' },
  { label: 'FACE SHAPE AI', to: '/face-shape-ai' },
  { label: 'VIRTUAL TRY-ON', to: '/virtual-try-on' },
  { label: 'STORES', to: '/stores' },
];

/* ------------------------------------------------------------------ */
/* Layout                                                             */
/* ------------------------------------------------------------------ */

export default function SiteLayout() {
  const { user, logout } = useAuth();
  const { itemCount } = useCart();
  const navigate = useNavigate();

  const { data: wishlistItems = [] } = useQuery({
    queryKey: ['wishlist', user?.id],
    queryFn: async () => {
      if (!user) return [];
      try {
        const res = await apiClient.get<any[]>('/wishlist');
        return Array.isArray(res) ? res : (res as any)?.data || [];
      } catch (err) {
        const { data, error } = await supabase.from('wishlists').select('id').eq('user_id', user.id);
        if (error) {
          console.error('Failed to fetch wishlist:', error);
          return [];
        }
        return data || [];
      }
    },
    enabled: !!user,
  });

  const [profileOpen, setProfileOpen] = useState(false);
  const profileDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery('');
      setMobileOpen(false);
    }
  };

  const userInitial = (
    user?.full_name ||
    user?.fullName ||
    user?.name ||
    user?.email ||
    'U'
  ).charAt(0).toUpperCase();

  const wishlistCount = wishlistItems.length;
  const cartCount = itemCount;

  return (
    <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-hidden bg-gray-50 font-sans text-gray-800">
      {/* ---- Mobile overlay ---- */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* ---- Header ---- */}
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white">
        {/* Mobile Header Bar */}
        <div className="flex md:hidden items-center justify-between w-full px-4 py-2.5">
          {/* Left: Hamburger + Logo + Brand Name */}
          <div className="flex items-center gap-2.5">
            <button onClick={() => setMobileOpen(true)} className="p-1.5 text-neutral-800" aria-label="Open menu">
              <MenuIcon className="w-5 h-5"/>
            </button>
            <Link className="flex items-center gap-2" to="/">
              <img src="/logo.svg" alt="SecondEye" className="h-7 w-auto" />
              <span className="font-serif text-lg font-bold tracking-tight text-[#3B0B24]">
                SecondEye
              </span>
            </Link>
          </div>

          {/* Right: Search + Wishlist + Cart + Profile Avatar */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMobileSearchOpen((prev) => !prev)}
              className="p-2 text-neutral-800 hover:text-neutral-600 transition-colors md:hidden"
              aria-label="Toggle Search"
            >
              <Search className="w-5 h-5"/>
            </button>
            <Link className="p-1 text-neutral-700 relative" to="/wishlist" aria-label="Wishlist">
              <HeartIcon className="w-5 h-5"/>
              {wishlistCount > 0 && <span className="absolute -top-1 -right-1 text-[9px] bg-[#3B0B24] text-white rounded-full w-4 h-4 flex items-center justify-center font-bold">{wishlistCount}</span>}
            </Link>
            <Link className="p-1 text-neutral-700 relative" to="/cart" aria-label="Cart">
              <ShoppingBagIcon className="w-5 h-5"/>
              {cartCount > 0 && <span className="absolute -top-1 -right-1 text-[9px] bg-[#3B0B24] text-white rounded-full w-4 h-4 flex items-center justify-center font-bold">{cartCount}</span>}
            </Link>
            <Link className="flex items-center justify-center w-7 h-7 rounded-full bg-[#3B0B24]/10 text-[#3B0B24] text-xs font-bold border border-[#3B0B24]/20" to={user ? "/profile" : "/login"} aria-label="Account">
              {user ? userInitial : <UserIcon className="w-3.5 h-3.5 text-[#3B0B24]" />}
            </Link>
          </div>
        </div>

        {/* Expandable Search Bar Below Mobile Navbar */}
        {isMobileSearchOpen && (
          <div className="md:hidden bg-white border-t border-neutral-200 px-4 py-3 shadow-sm transition-all">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (searchQuery.trim()) {
                  navigate(`/products?search=${encodeURIComponent(searchQuery.trim())}`);
                  setIsMobileSearchOpen(false);
                }
              }}
              className="relative flex items-center"
            >
              <Search className="w-4 h-4 absolute left-3 text-neutral-400"/>
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search eyewear, shapes, colors..."
                className="w-full pl-9 pr-10 py-2 text-sm bg-neutral-100 rounded-lg border border-transparent focus:border-[#3B0B24] focus:bg-white outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 text-xs text-neutral-400 hover:text-neutral-600"
                >
                  ✕
                </button>
              )}
            </form>
          </div>
        )}

        {/* Desktop Header Bar */}
        <div className="hidden md:flex mx-auto h-20 max-w-[1440px] items-center gap-6 px-4 lg:px-8">
          {/* Logo / Brand */}
          <Link to="/" className="flex items-center gap-2 shrink-0">
            <img src="/logo.png" alt="SecondEye Logo" className="h-10 w-10 rounded-lg object-contain" />
            <span className="font-display text-xl font-bold tracking-tight text-[#3D0324]">
              SecondEye
            </span>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden lg:flex items-center gap-6 xl:gap-8 ml-4 shrink-0">
            {navItems.map((item) =>
              item.label === 'VIRTUAL TRY-ON' ? (
                <div
                  key={item.label}
                  className="flex flex-col items-center justify-center -space-y-0.5 cursor-default select-none opacity-80"
                  title="Virtual Try-On is coming soon"
                >
                  <span className="text-xs font-semibold tracking-wider text-neutral-600">
                    VIRTUAL TRY-ON
                  </span>
                  <span className="text-[8px] font-extrabold uppercase tracking-widest text-[#800020] bg-[#800020]/10 border border-[#800020]/20 px-1.5 py-0.2 rounded-full">
                    COMING SOON
                  </span>
                </div>
              ) : (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-2 text-sm font-bold tracking-wide transition-colors duration-150 ${isActive
                      ? 'text-[#3D0324]'
                      : 'text-gray-800 hover:text-[#3D0324]'
                    }`
                  }
                >
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className="rounded-full bg-gradient-to-r from-amber-500/15 to-[#3D0324]/15 border border-[#3D0324]/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#3D0324] whitespace-nowrap shadow-2xs">
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              )
            )}
          </nav>

          {/* Search bar (desktop) - Takes up remaining space */}
          <div className="hidden md:block relative flex-1 max-w-xl w-full mx-auto">
            <form onSubmit={handleSearch}>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="What are you looking for?"
                className="w-full rounded-md border border-gray-200 bg-gray-50 py-2.5 pl-4 pr-10 text-sm text-gray-800 placeholder:text-gray-400 focus:border-[#3D0324] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#3D0324]"
              />
              <button
                type="submit"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#3D0324]"
              >
                <Icon d={icons.search} className="h-5 w-5" />
              </button>
            </form>
          </div>

          {/* Action icons */}
          <div className="flex items-center gap-6 shrink-0">
            {user && (
              <Link to="/wishlist" className="relative flex flex-col items-center gap-1 text-[#3A4A52] hover:text-[#3B062C] transition-colors" title="Wishlist">
                <Icon d={icons.heart} className="h-[22px] w-[22px]" />
                <span className="text-[11px] font-semibold hidden xl:block">Wishlist</span>
                {wishlistItems.length > 0 && (
                  <span className="absolute -top-1 -right-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#3D0324] px-1 text-[10px] font-bold text-white shadow-sm">
                    {wishlistItems.length > 9 ? '9+' : wishlistItems.length}
                  </span>
                )}
              </Link>
            )}

            <Link to="/cart" className="relative flex flex-col items-center gap-1 text-[#3A4A52] hover:text-[#3B062C] transition-colors" title="Cart">
              <Icon d={icons.cart} className="h-[22px] w-[22px]" />
              <span className="text-[11px] font-semibold hidden xl:block">Cart</span>
              {itemCount > 0 && (
                <span className="absolute -top-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#3D0324] px-1 text-[10px] font-bold text-white shadow-sm">
                  {itemCount > 9 ? '9+' : itemCount}
                </span>
              )}
            </Link>

            {user ? (
              <div className="relative" ref={profileDropdownRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen(!profileOpen)}
                  className="flex flex-col items-center gap-1 text-gray-800 hover:text-[#3D0324] transition-colors focus:outline-none"
                  title="Profile"
                >
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#3B062C]/10 text-[#3B062C] text-xs font-bold">
                    {userInitial}
                  </div>
                  <span className="text-[11px] font-semibold hidden xl:block">Profile</span>
                </button>

                {profileOpen && (
                  <div className="absolute right-0 top-full mt-2 w-48 rounded-lg border border-gray-200 bg-white shadow-lg py-1 z-50 animate-in fade-in zoom-in-95">
                    <div className="px-4 py-2 border-b border-gray-100">
                      <p className="text-sm font-bold text-gray-900 truncate">{user.fullName || user.full_name || user.name || 'User'}</p>
                      <p className="text-xs text-gray-500 truncate">{user.email}</p>
                    </div>
                    <Link
                      to="/profile"
                      onClick={() => setProfileOpen(false)}
                      className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 hover:text-[#3D0324]"
                    >
                      My Account
                    </Link>
                    <Link
                      to="/orders"
                      onClick={() => setProfileOpen(false)}
                      className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 hover:text-[#3D0324]"
                    >
                      My Orders
                    </Link>

                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        logout();
                        navigate('/');
                      }}
                      className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                    >
                      Log out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link to="/login" className="flex flex-col items-center gap-1 text-[#3A4A52] hover:text-[#3B062C] transition-colors" title="Sign In">
                <Icon d={icons.user} className="h-[22px] w-[22px]" />
                <span className="text-[11px] font-semibold hidden xl:block">Sign In</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* ---- Mobile drawer ---- */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col bg-white border-r border-gray-200
          transition-transform duration-200 ease-in-out lg:hidden
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}
        `}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-4 h-16">
          <Link to="/" className="flex items-center gap-2" onClick={() => setMobileOpen(false)}>
            <img src="/logo.svg" alt="SecondEye" className="h-7 w-auto" />
            <span className="font-serif text-lg font-bold tracking-tight text-[#3B0B24]">
              SecondEye
            </span>
          </Link>
          <button
            type="button"
            className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <Icon d={icons.close} className="h-5 w-5" />
          </button>
        </div>

        {/* Mobile search */}
        <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
          <form onSubmit={handleSearch} className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search eyewear…"
              className="w-full rounded-full border border-gray-300 bg-white py-2 pl-10 pr-4 text-xs outline-none transition-colors focus:border-[#3D0324]"
            />
            <Icon
              d={icons.search}
              className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#737373]"
            />
          </form>
        </div>

        <nav className="flex flex-1 flex-col gap-1 px-0 py-4 overflow-y-auto">
          {/* Brand Tiers: ESSENTIAL, PREMIUM, EXCLUSIVE */}
          {navItems.slice(0, 3).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between border-l-4 py-2.5 pl-4 pr-4 text-sm font-medium transition-colors ${isActive
                  ? 'border-[#3D0324] bg-gray-50 text-[#3D0324]'
                  : 'border-transparent text-gray-800 hover:bg-gray-50 hover:text-[#3D0324]'
                }`
              }
            >
              <span>{item.label}</span>
              {item.badge && (
                <span className="rounded-full bg-gradient-to-r from-amber-500/15 to-[#3D0324]/15 border border-[#3D0324]/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#3D0324]">
                  {item.badge}
                </span>
              )}
            </NavLink>
          ))}

          <div className="my-2.5 border-b border-neutral-100" />

          {/* AI Tools & Stores: FACE SHAPE AI, VIRTUAL TRY-ON */}
          {navItems.slice(3, 5).map((item) =>
            item.label === 'VIRTUAL TRY-ON' ? (
              <div
                key={item.label}
                className="flex items-center justify-between border-l-4 border-transparent py-2.5 pl-4 pr-4 text-sm font-medium cursor-default select-none opacity-80"
                title="Virtual Try-On is coming soon"
              >
                <div className="flex flex-col items-start justify-center -space-y-0.5">
                  <span className="text-sm font-semibold tracking-wider text-neutral-600">
                    VIRTUAL TRY-ON
                  </span>
                  <span className="text-[8px] font-extrabold uppercase tracking-widest text-[#800020] bg-[#800020]/10 border border-[#800020]/20 px-1.5 py-0.2 rounded-full mt-0.5">
                    COMING SOON
                  </span>
                </div>
              </div>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between border-l-4 py-2.5 pl-4 pr-4 text-sm font-medium transition-colors ${isActive
                    ? 'border-[#3D0324] bg-gray-50 text-[#3D0324]'
                    : 'border-transparent text-gray-800 hover:bg-gray-50 hover:text-[#3D0324]'
                  }`
                }
              >
                <span>{item.label}</span>
              </NavLink>
            )
          )}

          <div className="my-2.5 border-b border-neutral-100" />

          {/* Stores: STORES */}
          {navItems.slice(5, 6).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between border-l-4 py-2.5 pl-4 pr-4 text-sm font-medium transition-colors ${isActive
                  ? 'border-[#3D0324] bg-gray-50 text-[#3D0324]'
                  : 'border-transparent text-gray-800 hover:bg-gray-50 hover:text-[#3D0324]'
                }`
              }
            >
              <span>{item.label}</span>
            </NavLink>
          ))}

          <div className="my-2.5 border-b border-neutral-100" />

          {/* Account Links: My Profile, My Orders, Wishlist */}
          {user ? (
            <>
              <NavLink to="/profile" onClick={() => setMobileOpen(false)} className="block border-l-4 border-transparent py-2.5 pl-4 pr-4 text-sm font-medium text-gray-800 hover:bg-gray-50 hover:text-[#3D0324]">
                My Profile
              </NavLink>
              <NavLink to="/orders" onClick={() => setMobileOpen(false)} className="block border-l-4 border-transparent py-2.5 pl-4 pr-4 text-sm font-medium text-gray-800 hover:bg-gray-50 hover:text-[#3D0324]">
                My Orders
              </NavLink>
              <NavLink to="/wishlist" onClick={() => setMobileOpen(false)} className="block border-l-4 border-transparent py-2.5 pl-4 pr-4 text-sm font-medium text-gray-800 hover:bg-gray-50 hover:text-[#3D0324]">
                Wishlist
              </NavLink>

              <div className="my-2.5 border-b border-neutral-100" />

              <button
                type="button"
                onClick={async () => {
                  setMobileOpen(false);
                  await logout();
                  navigate('/');
                }}
                className="flex items-center gap-2.5 border-l-4 border-transparent py-2.5 pl-4 pr-4 text-sm font-semibold text-rose-700 hover:bg-rose-50 hover:text-rose-800 transition-colors w-full text-left"
              >
                <LogOutIcon className="h-4 w-4" />
                <span>Log Out</span>
              </button>
            </>
          ) : (
            <NavLink to="/login" onClick={() => setMobileOpen(false)} className="block border-l-4 border-transparent py-2.5 pl-4 pr-4 text-sm font-medium text-gray-800 hover:bg-gray-50 hover:text-[#3D0324]">
              Sign In / Register
            </NavLink>
          )}
        </nav>
      </aside>

      {/* ---- Main content ---- */}
      <main className="flex-1 w-full max-w-full overflow-x-hidden">
        <Outlet />
      </main>



      {/* ---- Footer ---- */}
      <footer className="px-6 py-10 md:py-16 md:px-12 bg-[#2D061A] text-white w-full overflow-hidden border-t border-white/10 mt-auto">
        <div className="mx-auto max-w-[1440px]">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-8 md:gap-12">
            {/* Brand Block */}
            <div className="max-w-sm">
              <Link to="/" className="flex items-center gap-2 mb-4">
                <img src="/logo-reverse.png" alt="SecondEye" className="h-9 w-auto rounded-md object-contain opacity-95" />
                <span className="font-display text-xl font-bold text-white tracking-tight">SecondEye</span>
              </Link>
              <p className="text-xs md:text-sm text-rose-100/70 max-w-xs mb-6 leading-relaxed">
                Premium Eyewear for every Eye. Redefining how you see the world.
              </p>
            </div>

            {/* Navigation Columns */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-6 md:gap-8 pt-4 border-t border-white/10 md:border-0 flex-1 max-w-2xl">
              <div>
                <h3 className="text-[11px] md:text-xs font-extrabold uppercase tracking-widest text-amber-200/90 mb-3">
                  Quick Links
                </h3>
                <ul className="space-y-2 text-xs md:text-sm text-neutral-300">
                  <li><Link to="/products" className="hover:text-white transition-colors">All Products</Link></li>
                  <li><Link to="/face-shape-ai" className="hover:text-white transition-colors">Face Shape AI</Link></li>
                  <li><Link to="/compare" className="hover:text-white transition-colors">Compare Frames</Link></li>
                  <li><Link to="/stores" className="hover:text-white transition-colors">Store Locator</Link></li>
                </ul>
              </div>

              <div>
                <h3 className="text-[11px] md:text-xs font-extrabold uppercase tracking-widest text-amber-200/90 mb-3">
                  Shop
                </h3>
                <ul className="space-y-2 text-xs md:text-sm text-neutral-300">
                  <li><Link to="/products?category=eyeglasses" className="hover:text-white transition-colors">Eyeglasses</Link></li>
                  <li><Link to="/products?category=sunglasses" className="hover:text-white transition-colors">Sunglasses</Link></li>
                  <li><Link to="/products?category=computer+glasses" className="hover:text-white transition-colors">Computer Glasses</Link></li>
                  <li><Link to="/orders" className="hover:text-white transition-colors">Track Order</Link></li>
                  <li><Link to="/profile" className="hover:text-white transition-colors">My Account</Link></li>
                </ul>
              </div>

              <div className="col-span-2 md:col-span-1">
                <h3 className="text-[11px] md:text-xs font-extrabold uppercase tracking-widest text-amber-200/90 mb-3">
                  Policies &amp; Support
                </h3>
                <ul className="space-y-2 text-xs md:text-sm text-neutral-300">
                  <li><Link to="/terms-conditions#shipping-returns" className="hover:text-white transition-colors">Shipping &amp; Returns</Link></li>
                  <li><Link to="/terms-conditions" className="hover:text-white transition-colors">Terms &amp; Conditions</Link></li>
                  <li><Link to="/privacy-policy" className="hover:text-white transition-colors">Privacy Policy</Link></li>
                  <li><Link to="/disclaimer" className="hover:text-white transition-colors">Legal &amp; Medical Disclaimer</Link></li>
                  <li><a href="mailto:secondeye.co@gmail.com" className="hover:text-white transition-colors">Contact Us</a></li>
                </ul>
              </div>
            </div>
          </div>

          {/* Copyright Bottom Bar */}
          <div className="mt-8 pt-6 border-t border-white/10 text-center text-[10px] md:text-xs text-white/50 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div>
              © {new Date().getFullYear()} SecondEye Opticals. All rights reserved.
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 md:gap-4 text-white/60">
              <Link to="/privacy-policy" className="hover:text-white transition-colors">Privacy Policy</Link>
              <span>•</span>
              <Link to="/terms-conditions" className="hover:text-white transition-colors">Terms &amp; Conditions</Link>
              <span>•</span>
              <Link to="/disclaimer" className="hover:text-white transition-colors">Disclaimer</Link>
              <span>•</span>
              <Link to="/terms-conditions#shipping-returns" className="hover:text-white transition-colors">Shipping &amp; Returns</Link>
            </div>
          </div>
        </div>
      </footer>
      <CompareModal />
    </div>
  );
}