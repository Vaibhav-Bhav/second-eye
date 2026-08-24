import { useState, useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../../contexts/AuthContext';
import { useCart } from '../../contexts/CartContext';
import { CompareActionBar } from '../compare/CompareActionBar';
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
}

const navItems: NavItem[] = [
  { label: 'EYEGLASSES', to: '/products?category=eyeglasses' },
  { label: 'SUNGLASSES', to: '/products?category=sunglasses' },
  { label: 'COMPUTER GLASSES', to: '/products?category=computer+glasses' },
  { label: 'FACE SHAPE AI', to: '/face-shape-ai' },
  { label: 'STORES', to: '/stores' },
];

/* ------------------------------------------------------------------ */
/* Layout                                                             */
/* ------------------------------------------------------------------ */

export default function SiteLayout() {
  const { user, logout } = useAuth();
  const { itemCount } = useCart();
  const navigate = useNavigate();
  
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
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/products?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery('');
      setMobileOpen(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F2E8] font-sans text-[#3A4A52]">
      {/* ---- Mobile overlay ---- */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* ---- Header ---- */}
      <header className="sticky top-0 z-30 border-b border-[#3A4A52]/15 bg-[#F5F2E8]">
        <div className="mx-auto flex h-20 max-w-[1440px] items-center gap-6 px-4 lg:px-8">
          
          {/* Mobile hamburger */}
          <button
            type="button"
            className="btn-ghost !p-1.5 lg:hidden"
            onClick={() => setMobileOpen(true)}
          >
            <Icon d={icons.menu} className="h-6 w-6" />
          </button>

          {/* Logo / Brand */}
          <Link to="/" className="flex items-center gap-2 shrink-0">
            <img src="/logo.jpg" alt="SecondEye Logo" className="h-10 w-10 rounded-lg object-contain" />
            <span className="hidden sm:block font-display text-xl font-bold tracking-tight text-[#3B062C]">
              SecondEye
            </span>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden lg:flex items-center gap-6 xl:gap-8 ml-4 shrink-0">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `text-sm font-bold tracking-wide transition-colors duration-150 ${
                    isActive
                      ? 'text-[#3B062C]'
                      : 'text-[#3A4A52] hover:text-[#3B062C]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Search bar (desktop) - Takes up remaining space */}
          <div className="hidden md:block relative flex-1 max-w-xl w-full mx-auto">
            <form onSubmit={handleSearch}>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="What are you looking for?"
                className="w-full rounded-md border border-[#3A4A52]/20 bg-[#EDE9DB] py-2.5 pl-4 pr-10 text-sm text-[#3A4A52] placeholder:text-[#3A4A52]/50 focus:border-[#3B062C] focus:outline-none focus:ring-1 focus:ring-[#3B062C]"
              />
              <button
                type="submit"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#3A4A52]/50 hover:text-[#3B062C]"
              >
                <Icon d={icons.search} className="h-5 w-5" />
              </button>
            </form>
          </div>

          {/* Action icons */}
          <div className="flex items-center gap-6 shrink-0">
            {user && (
              <Link to="/wishlist" className="flex flex-col items-center gap-1 text-[#3A4A52] hover:text-[#3B062C] transition-colors" title="Wishlist">
                <Icon d={icons.heart} className="h-[22px] w-[22px]" />
                <span className="text-[11px] font-semibold hidden xl:block">Wishlist</span>
              </Link>
            )}

            <Link to="/cart" className="relative flex flex-col items-center gap-1 text-[#3A4A52] hover:text-[#3B062C] transition-colors" title="Cart">
              <Icon d={icons.cart} className="h-[22px] w-[22px]" />
              <span className="text-[11px] font-semibold hidden xl:block">Cart</span>
              {itemCount > 0 && (
                <span className="absolute -top-2 -right-2 flex h-4 w-4 items-center justify-center rounded-full bg-[#D4AF37] text-[10px] font-bold text-[#3B062C] shadow-sm">
                  {itemCount > 9 ? '9+' : itemCount}
                </span>
              )}
            </Link>

            {user ? (
              <div className="relative" ref={profileDropdownRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen(!profileOpen)}
                  className="flex flex-col items-center gap-1 text-[#3A4A52] hover:text-[#3B062C] transition-colors focus:outline-none"
                  title="Profile"
                >
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#3B062C]/10 text-[#3B062C] text-xs font-bold">
                    {user.fullName.charAt(0).toUpperCase()}
                  </div>
                  <span className="text-[11px] font-semibold hidden xl:block">Profile</span>
                </button>

                {profileOpen && (
                  <div className="absolute right-0 top-full mt-2 w-48 rounded-lg border border-[#3A4A52]/20 bg-[#F5F2E8] shadow-lg py-1 z-50 animate-in fade-in zoom-in-95">
                    <div className="px-4 py-2 border-b border-[#3A4A52]/10">
                      <p className="text-sm font-bold text-[#3A4A52] truncate">{user.fullName}</p>
                      <p className="text-xs text-[#3A4A52]/50 truncate">{user.email}</p>
                    </div>
                    <Link 
                      to="/profile" 
                      onClick={() => setProfileOpen(false)}
                      className="block px-4 py-2 text-sm text-[#3A4A52] hover:bg-[#EAE6D6] hover:text-[#3B062C]"
                    >
                      My Account
                    </Link>
                    <Link 
                      to="/orders" 
                      onClick={() => setProfileOpen(false)}
                      className="block px-4 py-2 text-sm text-[#3A4A52] hover:bg-[#EAE6D6] hover:text-[#3B062C]"
                    >
                      My Orders
                    </Link>
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        logout();
                        navigate('/');
                      }}
                      className="w-full text-left px-4 py-2 text-sm text-[#FF4D4D] hover:bg-[#FF4D4D]/5"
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
          fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col bg-[#F5F2E8] border-r border-[#3A4A52]/15
          transition-transform duration-200 ease-in-out lg:hidden
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}
        `}
      >
        <div className="flex items-center justify-between border-b border-[#3A4A52]/40 px-4 h-20">
          <Link to="/" className="flex items-center gap-2" onClick={() => setMobileOpen(false)}>
            <img src="/logo.jpg" alt="SecondEye Logo" className="h-8 w-8 rounded-lg object-contain" />
            <span className="font-display text-lg font-bold text-[#3B062C]">
              SecondEye
            </span>
          </Link>
          <button
            type="button"
            className="rounded-md p-2 text-[#3A4A52] hover:bg-[#EAE6D6] hover:text-[#3B062C]"
            onClick={() => setMobileOpen(false)}
          >
            <Icon d={icons.close} className="h-6 w-6" />
          </button>
        </div>

        {/* Mobile search */}
        <div className="px-4 py-4 border-b border-[#3A4A52]/15 bg-[#EDE9DB]">
          <form onSubmit={handleSearch} className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search eyewear…"
              className="w-full rounded-md border border-[#3A4A52]/20 bg-[#F5F2E8] py-2.5 pl-10 pr-4 text-sm focus:border-[#3B062C] focus:outline-none"
            />
            <Icon
              d={icons.search}
              className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-[#737373]"
            />
          </form>
        </div>

        <nav className="flex flex-1 flex-col gap-1 px-3 py-4 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `rounded-lg px-3 py-3 text-sm font-bold tracking-wide transition-colors duration-150 ${
                  isActive
                    ? 'bg-[#3B062C]/10 text-[#3B062C]'
                    : 'text-[#3A4A52] hover:bg-[#EAE6D6] hover:text-[#3B062C]'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}

          <hr className="my-4 border-[#3A4A52]/40" />

          {user ? (
            <>
              <NavLink to="/profile" onClick={() => setMobileOpen(false)} className="rounded-lg px-3 py-3 text-sm font-bold text-[#3A4A52] hover:bg-[#EAE6D6]">
                My Profile
              </NavLink>
              <NavLink to="/orders" onClick={() => setMobileOpen(false)} className="rounded-lg px-3 py-3 text-sm font-bold text-[#3A4A52] hover:bg-[#EAE6D6]">
                My Orders
              </NavLink>
              <NavLink to="/wishlist" onClick={() => setMobileOpen(false)} className="rounded-lg px-3 py-3 text-sm font-bold text-[#3A4A52] hover:bg-[#EAE6D6]">
                Wishlist
              </NavLink>
            </>
          ) : (
            <NavLink to="/login" onClick={() => setMobileOpen(false)} className="rounded-lg px-3 py-3 text-sm font-bold text-[#3B062C] hover:bg-[#3B062C]/10">
              Sign In / Register
            </NavLink>
          )}
        </nav>
      </aside>

      {/* ---- Main content ---- */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* ---- Footer ---- */}
      <footer className="border-t border-[#3A4A52]/15 bg-[#EAE6D6] mt-auto">
        <div className="mx-auto max-w-[1440px] px-4 py-12 lg:px-8">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <img src="/logo.jpg" alt="SecondEye Logo" className="h-8 w-8 rounded-lg object-contain" />
                <span className="font-display text-xl font-bold text-[#3B062C]">SecondEye</span>
              </div>
              <p className="text-sm text-neutral-600 leading-relaxed">
                Premium eyewear for every eye. Eyeglasses, sunglasses, computer glasses &amp; more.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#3B062C] mb-4 uppercase tracking-wider">Quick Links</h3>
              <ul className="space-y-3 text-sm">
                <li><Link to="/products" className="text-[#3A4A52]/70 hover:text-[#3B062C] hover:font-medium transition-all">All Products</Link></li>
                <li><Link to="/face-shape-ai" className="text-[#3A4A52]/70 hover:text-[#3B062C] hover:font-medium transition-all">Face Shape AI</Link></li>
                <li><Link to="/compare" className="text-[#3A4A52]/70 hover:text-[#3B062C] hover:font-medium transition-all">Compare Frames</Link></li>
                <li><Link to="/stores" className="text-[#3A4A52]/70 hover:text-[#3B062C] hover:font-medium transition-all">Store Locator</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#3B062C] mb-4 uppercase tracking-wider">Customer</h3>
              <ul className="space-y-3 text-sm">
                <li><Link to="/eye-test-request" className="text-[#3A4A52]/70 hover:text-[#3B062C] hover:font-medium transition-all">Book Eye Test</Link></li>
                <li><Link to="/orders" className="text-[#3A4A52]/70 hover:text-[#3B062C] hover:font-medium transition-all">Track Order</Link></li>
                <li><Link to="/profile" className="text-[#3A4A52]/70 hover:text-[#3B062C] hover:font-medium transition-all">My Account</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#3B062C] mb-4 uppercase tracking-wider">Contact Us</h3>
              <ul className="space-y-3 text-sm text-[#3A4A52]/70">
                <li>Email: info@secondeye.in</li>
                <li>Phone: +91 98765 43210</li>
                <li>Mon – Sat: 10 AM – 8 PM</li>
              </ul>
            </div>
          </div>
          <div className="mt-12 border-t border-neutral-300/40 pt-8 text-center text-xs text-neutral-600">
            © {new Date().getFullYear()} SecondEye Opticals. All rights reserved.
          </div>
        </div>
      </footer>
      <CompareActionBar />
      <CompareModal />
    </div>
  );
}