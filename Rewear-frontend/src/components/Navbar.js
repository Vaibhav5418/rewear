import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useNotifications } from "../context/NotificationContext";
import { useWishlist } from "../context/WishlistContext";

const NAV_CATEGORIES = [
  { label: "Shop All", category: "" },
  { label: "Women", category: "Women" },
  { label: "Men", category: "Men" },
  { label: "Outerwear", category: "Outerwear" },
  { label: "Accessories", category: "Accessories" },
];

function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { wishlistCount } = useWishlist();
  const { cartCount } = useCart();
  const { notifications, unreadCount, markAllRead } = useNotifications();

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const notifContainerRef = useRef(null);
  const profileContainerRef = useRef(null);
  const searchInputRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchOpen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setNotifOpen(false);
        setProfileMenuOpen(false);
        setMobileMenuOpen(false);
        setSearchOpen(false);
      }
    };

    const handlePointerDown = (e) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (profileContainerRef.current && !profileContainerRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    setMobileMenuOpen(false);
    setSearchOpen(false);
    navigate(trimmed ? `/shop?search=${encodeURIComponent(trimmed)}` : "/shop");
  };

  const handleCategoryClick = (category) => {
    setMobileMenuOpen(false);
    navigate(category ? `/shop?category=${encodeURIComponent(category)}` : "/shop");
  };

  const handleLogout = () => {
    logout();
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    navigate("/login");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/95 backdrop-blur-sm">
      {/* Understated atelier announcement bar */}
      <div className="border-b border-line/70 bg-canvas-subtle px-4 py-1.5 text-center text-[10px] font-medium uppercase tracking-[0.22em] text-charcoal-soft">
        Archival Circular Tailoring · Complimentary Delivery on All Orders
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Left: Mobile Toggle + Editorial Nav */}
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex items-center justify-center p-1.5 text-charcoal lg:hidden"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="navbar-mobile-menu"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                {mobileMenuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.25} d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.25} d="M4 7h16M4 12h16M4 17h16" />
                )}
              </svg>
            </button>

            <nav className="hidden items-center gap-6 lg:flex" aria-label="Primary categories">
              {NAV_CATEGORIES.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleCategoryClick(item.category)}
                  className="text-[11px] font-medium uppercase tracking-[0.18em] text-charcoal-soft transition-colors hover:text-charcoal"
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          {/* Center: Minimal Wordmark */}
          <Link
            to="/"
            className="font-serif text-2xl font-medium tracking-[0.26em] text-charcoal sm:text-[26px]"
          >
            REWEAR
          </Link>

          {/* Right Actions */}
          <div className="flex items-center gap-4 sm:gap-5">
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-label="Search collection"
              aria-expanded={searchOpen}
              className="hidden items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal-soft transition-colors hover:text-charcoal md:inline-flex"
            >
              <span>Search</span>
            </button>

            <Link
              to="/add-item"
              className="hidden text-[11px] font-medium uppercase tracking-[0.16em] text-forest transition-colors hover:text-charcoal sm:inline-block"
            >
              Sell
            </Link>

            <Link
              to="/wishlist"
              aria-label="Wishlist"
              className="text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal-soft transition-colors hover:text-charcoal"
            >
              Saved{wishlistCount > 0 ? ` (${wishlistCount})` : ""}
            </Link>

            <Link
              to="/cart"
              aria-label="Shopping Bag"
              className="text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal transition-colors hover:text-forest"
            >
              Bag ({cartCount})
            </Link>

            {isAuthenticated && (
              <div className="relative" ref={notifContainerRef}>
                <button
                  type="button"
                  aria-label="Notifications"
                  aria-haspopup="true"
                  aria-expanded={notifOpen}
                  aria-controls="navbar-notifications-menu"
                  onClick={() => {
                    const next = !notifOpen;
                    setNotifOpen(next);
                    if (next) {
                      setProfileMenuOpen(false);
                      markAllRead();
                    }
                  }}
                  className="relative inline-flex items-center justify-center p-1 text-charcoal-soft transition-colors hover:text-charcoal"
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.4}
                      d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                    />
                  </svg>
                  {unreadCount > 0 && (
                    <span className="ml-1 text-[10px] font-semibold text-forest">
                      · {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div
                    id="navbar-notifications-menu"
                    role="region"
                    aria-label="Notifications"
                    className="absolute right-0 mt-3 w-80 border border-line bg-white p-4 shadow-editorial-hover"
                  >
                    <div className="flex items-center justify-between border-b border-line pb-2.5">
                      <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-olive">
                        Notifications
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-[10px] uppercase tracking-[0.15em] text-charcoal-muted hover:text-charcoal"
                      >
                        Close
                      </button>
                    </div>
                    <div className="mt-2 max-h-72 divide-y divide-line overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="py-6 text-center text-xs text-charcoal-muted">
                          No new updates.
                        </p>
                      ) : (
                        notifications.slice(0, 10).map((n) => (
                          <Link
                            key={n._id}
                            to={n.link || "/dashboard"}
                            onClick={() => setNotifOpen(false)}
                            className="block py-2.5 transition-colors hover:bg-canvas-subtle/50"
                          >
                            <p className="text-xs font-medium text-charcoal">{n.title}</p>
                            {n.body && (
                              <p className="mt-0.5 line-clamp-2 text-[11px] text-charcoal-muted">
                                {n.body}
                              </p>
                            )}
                          </Link>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {isAuthenticated ? (
              <div className="relative" ref={profileContainerRef}>
                <button
                  type="button"
                  onClick={() => {
                    const next = !profileMenuOpen;
                    setProfileMenuOpen(next);
                    if (next) setNotifOpen(false);
                  }}
                  className="flex items-center gap-2 border-b border-transparent py-1 text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal transition-colors hover:border-charcoal"
                  aria-haspopup="menu"
                  aria-expanded={profileMenuOpen}
                  aria-controls="navbar-profile-menu"
                >
                  <span className="max-w-[90px] truncate">{user?.name}</span>
                </button>

                {profileMenuOpen && (
                  <div
                    id="navbar-profile-menu"
                    role="menu"
                    aria-label="Account menu"
                    className="absolute right-0 mt-3 w-60 border border-line bg-white p-3 shadow-editorial-hover"
                  >
                    <div className="border-b border-line pb-3">
                      <p className="truncate font-serif text-lg text-charcoal">{user?.name}</p>
                      <p className="truncate text-[11px] text-charcoal-muted">{user?.email}</p>
                      <p className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-forest">
                        Wallet · Rs. {Number(user?.points ?? 0).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="space-y-0.5 py-2">
                      <Link
                        to="/dashboard"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block px-2 py-1.5 text-xs text-charcoal-soft transition-colors hover:bg-canvas-subtle hover:text-charcoal"
                      >
                        My Wardrobe &amp; Profile
                      </Link>
                      <Link
                        to="/orders"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block px-2 py-1.5 text-xs text-charcoal-soft transition-colors hover:bg-canvas-subtle hover:text-charcoal"
                      >
                        Orders &amp; Sales
                      </Link>
                      <Link
                        to="/messages"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block px-2 py-1.5 text-xs text-charcoal-soft transition-colors hover:bg-canvas-subtle hover:text-charcoal"
                      >
                        Messages
                      </Link>
                      <Link
                        to="/exchanges"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block px-2 py-1.5 text-xs text-charcoal-soft transition-colors hover:bg-canvas-subtle hover:text-charcoal"
                      >
                        Exchanges
                      </Link>
                      <Link
                        to="/wishlist"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block px-2 py-1.5 text-xs text-charcoal-soft transition-colors hover:bg-canvas-subtle hover:text-charcoal"
                      >
                        Saved ({wishlistCount})
                      </Link>
                      <Link
                        to="/add-item"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block px-2 py-1.5 text-xs text-charcoal-soft transition-colors hover:bg-canvas-subtle hover:text-charcoal"
                      >
                        List a Piece
                      </Link>
                      {isAdmin && (
                        <Link
                          to="/admin"
                          onClick={() => setProfileMenuOpen(false)}
                          className="block px-2 py-1.5 text-xs font-medium text-forest transition-colors hover:bg-forest-tint"
                        >
                          Admin Moderation
                        </Link>
                      )}
                    </div>
                    <div className="border-t border-line pt-2">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full px-2 py-1.5 text-left text-[11px] font-medium uppercase tracking-[0.14em] text-terracotta transition-colors hover:bg-terracotta-tint"
                      >
                        Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden items-center gap-4 sm:flex">
                <Link
                  to="/login"
                  className="text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal-soft transition-colors hover:text-charcoal"
                >
                  Sign In
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Minimal Search Bar */}
        {searchOpen && (
          <form
            onSubmit={handleSearchSubmit}
            className="hidden border-t border-line py-3 md:flex md:items-center md:gap-4"
          >
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search cashmere, tailored coats, linen..."
              className="flex-1 border-none bg-transparent py-1.5 text-sm text-charcoal placeholder:text-charcoal-muted focus:outline-none"
            />
            <button type="submit" className="btn-ghost text-[11px]">
              Search →
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="text-[11px] uppercase tracking-[0.15em] text-charcoal-muted hover:text-charcoal"
            >
              Close
            </button>
          </form>
        )}

        {/* Mobile menu & search */}
        {mobileMenuOpen && (
          <div id="navbar-mobile-menu" className="border-t border-line py-5 lg:hidden">
            <form onSubmit={handleSearchSubmit} className="mb-4 md:hidden">
              <input
                type="search"
                aria-label="Search pieces, brands, sizes"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search archival pieces..."
                className="input-editorial py-2.5"
              />
            </form>
            <div className="flex flex-wrap gap-3 pb-4">
              {NAV_CATEGORIES.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleCategoryClick(item.category)}
                  className="border border-line bg-white px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-charcoal-soft hover:border-charcoal hover:text-charcoal"
                >
                  {item.label}
                </button>
              ))}
            </div>
            {isAuthenticated && (
              <div className="grid grid-cols-2 gap-2 border-t border-line py-4">
                <Link
                  to="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="border border-line bg-white px-3 py-2 text-xs text-charcoal-soft hover:border-charcoal hover:text-charcoal"
                >
                  Dashboard
                </Link>
                <Link
                  to="/orders"
                  onClick={() => setMobileMenuOpen(false)}
                  className="border border-line bg-white px-3 py-2 text-xs text-charcoal-soft hover:border-charcoal hover:text-charcoal"
                >
                  Orders
                </Link>
                <Link
                  to="/messages"
                  onClick={() => setMobileMenuOpen(false)}
                  className="border border-line bg-white px-3 py-2 text-xs text-charcoal-soft hover:border-charcoal hover:text-charcoal"
                >
                  Messages
                </Link>
                <Link
                  to="/exchanges"
                  onClick={() => setMobileMenuOpen(false)}
                  className="border border-line bg-white px-3 py-2 text-xs text-charcoal-soft hover:border-charcoal hover:text-charcoal"
                >
                  Exchanges
                </Link>
                <Link
                  to="/wishlist"
                  onClick={() => setMobileMenuOpen(false)}
                  className="border border-line bg-white px-3 py-2 text-xs text-charcoal-soft hover:border-charcoal hover:text-charcoal"
                >
                  Wishlist ({wishlistCount})
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="border border-forest/30 bg-forest-tint px-3 py-2 text-xs font-medium text-forest"
                  >
                    Admin Panel
                  </Link>
                )}
              </div>
            )}
            <div className="flex flex-col gap-2 border-t border-line pt-4 sm:hidden">
              <Link
                to="/add-item"
                onClick={() => setMobileMenuOpen(false)}
                className="btn-primary py-3 text-center"
              >
                Sell Your Style
              </Link>
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-secondary border-terracotta/40 py-2.5 text-center text-xs text-terracotta"
                >
                  Sign out
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="btn-secondary py-2.5 text-center"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="btn-secondary py-2.5 text-center"
                  >
                    Join ReWear
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

export default Navbar;
