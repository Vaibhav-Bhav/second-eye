import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../../contexts/AuthContext';
import { useCart } from '../../contexts/CartContext';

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
  search:
    'M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z',
  cart: 'M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z',
  heart:
    'M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z',
  user: 'M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z',
  logout:
    'M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9',
};

/* ------------------------------------------------------------------ */
/* Navigation config                                                   */
/* ------------------------------------------------------------------ */

interface NavItem {
  label: string;
  to: string;
}

const navItems: NavItem[] = [
  { label: 'Home', to: '/' },
  { label: 'Products', to: '/products' },
  { label: 'Face Shape AI', to: '/face-shape-ai' },
  { label: 'Eye Test', to: '/eye-test-request' },
  { label: 'Stores', to: '/stores' },
];

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */

export default function SiteLayout() {
  const { user, logout } = useAuth();
  const { itemCount } = useCart();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/products?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery('');
      setSearchOpen(false);
      setMobileOpen(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      {/* ---- Mobile overlay ---- */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* ---- Header ---- */}
      <header className="sticky top-0 z-30 border-b border-neutral-300/40 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 lg:px-6">
          {/* Mobile hamburger */}
          <button
            type="button"
            className="btn-ghost !p-1.5 lg:hidden"
            onClick={() => setMobileOpen(true)}
          >
            <Icon d={icons.menu} />
          </button>

          {/* Logo / Brand */}
          <Link to="/" className="flex items-center gap-2 shrink-0">
            <img src="/logo.jpg" alt="SecondEye Logo" className="h-9 w-9 rounded-lg object-contain" />
            <span className="hidden sm:block font-display text-lg font-semibold text-neutral-900">
              SecondEye
            </span>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden lg:flex items-center gap-1 ml-6">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 ${
                    isActive
                      ? 'bg-primary/10 text-primary'
                      : 'text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex-1" />

          {/* Search toggle (desktop) */}
          <div className="hidden md:block relative">
            {searchOpen ? (
              <form onSubmit={handleSearch} className="flex items-center gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search eyewear…"
                  className="input !w-56 !py-1.5 text-sm"
                  autoFocus
                />
                <button
                  type="button"
                  className="btn-ghost !p-1"
                  onClick={() => setSearchOpen(false)}
                >
                  <Icon d={icons.close} className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                className="btn-ghost !p-2"
                onClick={() => setSearchOpen(true)}
                title="Search"
              >
                <Icon d={icons.search} />
              </button>
            )}
          </div>

          {/* Action icons */}
          <div className="flex items-center gap-1">
            {user && (
              <Link to="/wishlist" className="btn-ghost !p-2 relative" title="Wishlist">
                <Icon d={icons.heart} />
              </Link>
            )}

            <Link to="/cart" className="btn-ghost !p-2 relative" title="Cart">
              <Icon d={icons.cart} />
              {itemCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-white">
                  {itemCount > 9 ? '9+' : itemCount}
                </span>
              )}
            </Link>

            {user ? (
              <div className="flex items-center gap-1.5 ml-1">
                <Link to="/profile" className="btn-ghost !p-2" title="Profile">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">
                    {user.fullName
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                </Link>
                <button
                  type="button"
                  className="btn-ghost !p-1.5 text-neutral-600 hover:text-error"
                  onClick={logout}
                  title="Log out"
                >
                  <Icon d={icons.logout} className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Link to="/login" className="btn-primary !py-1.5 !px-3 text-xs ml-1">
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* ---- Mobile drawer ---- */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col bg-white border-r border-neutral-300/50
          transition-transform duration-200 ease-in-out lg:hidden
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}
        `}
      >
        <div className="flex items-center justify-between border-b border-neutral-300/40 px-4 h-16">
          <Link to="/" className="flex items-center gap-2" onClick={() => setMobileOpen(false)}>
            <img src="/logo.jpg" alt="SecondEye Logo" className="h-8 w-8 rounded-lg object-contain" />
            <span className="font-display text-sm font-semibold text-neutral-900">
              SecondEye
            </span>
          </Link>
          <button
            type="button"
            className="btn-ghost !p-1"
            onClick={() => setMobileOpen(false)}
          >
            <Icon d={icons.close} />
          </button>
        </div>

        {/* Mobile search */}
        <div className="px-3 py-3 border-b border-neutral-300/40">
          <form onSubmit={handleSearch} className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search eyewear…"
              className="input !py-2 !pl-9"
            />
            <Icon
              d={icons.search}
              className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-600/60"
            />
          </form>
        </div>

        <nav className="flex flex-1 flex-col gap-1 px-3 py-3 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? 'bg-primary text-white'
                    : 'text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}

          <hr className="my-2 border-neutral-300/40" />

          {user ? (
            <>
              <NavLink
                to="/profile"
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive ? 'bg-primary text-white' : 'text-neutral-600 hover:bg-neutral-50'
                  }`
                }
              >
                My Profile
              </NavLink>
              <NavLink
                to="/orders"
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive ? 'bg-primary text-white' : 'text-neutral-600 hover:bg-neutral-50'
                  }`
                }
              >
                My Orders
              </NavLink>
              <NavLink
                to="/wishlist"
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive ? 'bg-primary text-white' : 'text-neutral-600 hover:bg-neutral-50'
                  }`
                }
              >
                Wishlist
              </NavLink>
            </>
          ) : (
            <NavLink
              to="/login"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-primary hover:bg-primary/5"
            >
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
      <footer className="border-t border-neutral-300/40 bg-white mt-auto">
        <div className="mx-auto max-w-7xl px-4 py-10 lg:px-6">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {/* Brand */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <img src="/logo.jpg" alt="SecondEye Logo" className="h-8 w-8 rounded-lg object-contain" />
                <span className="font-display text-lg font-semibold text-neutral-900">
                  SecondEye
                </span>
              </div>
              <p className="text-sm text-neutral-600 leading-relaxed">
                Premium eyewear for every eye. Eyeglasses, sunglasses, computer glasses &amp; more.
              </p>
            </div>

            {/* Quick Links */}
            <div>
              <h3 className="text-sm font-semibold text-neutral-900 mb-3 !font-sans">Quick Links</h3>
              <ul className="space-y-2 text-sm">
                <li><Link to="/products" className="text-neutral-600 hover:text-primary transition-colors">All Products</Link></li>
                <li><Link to="/face-shape-ai" className="text-neutral-600 hover:text-primary transition-colors">Face Shape AI</Link></li>
                <li><Link to="/compare" className="text-neutral-600 hover:text-primary transition-colors">Compare Frames</Link></li>
                <li><Link to="/stores" className="text-neutral-600 hover:text-primary transition-colors">Store Locator</Link></li>
              </ul>
            </div>

            {/* Customer */}
            <div>
              <h3 className="text-sm font-semibold text-neutral-900 mb-3 !font-sans">Customer</h3>
              <ul className="space-y-2 text-sm">
                <li><Link to="/eye-test-request" className="text-neutral-600 hover:text-primary transition-colors">Book Eye Test</Link></li>
                <li><Link to="/orders" className="text-neutral-600 hover:text-primary transition-colors">Track Order</Link></li>
                <li><Link to="/profile" className="text-neutral-600 hover:text-primary transition-colors">My Account</Link></li>
              </ul>
            </div>

            {/* Contact */}
            <div>
              <h3 className="text-sm font-semibold text-neutral-900 mb-3 !font-sans">Contact</h3>
              <ul className="space-y-2 text-sm text-neutral-600">
                <li>Email: info@secondeye.in</li>
                <li>Phone: +91 98765 43210</li>
                <li>Mon – Sat: 10 AM – 8 PM</li>
              </ul>
            </div>
          </div>

          <div className="mt-8 border-t border-neutral-300/40 pt-6 text-center text-xs text-neutral-600">
            © {new Date().getFullYear()} SecondEye Opticals. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
