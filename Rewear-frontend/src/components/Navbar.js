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
  { label: "Footwear", category: "Footwear" },
  { label: "Accessories", category: "Accessories" },
];

function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { wishlistCount } = useWishlist();
  const { cartCount } = useCart();
  const { notifications, unreadCount, markAllRead } = useNotifications();
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifContainerRef = useRef(null);
  const profileContainerRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setNotifOpen(false);
        setProfileMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };

    const handlePointerDown = (e) => {
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(e.target)
      ) {
        setNotifOpen(false);
      }
      if (
        profileContainerRef.current &&
        !profileContainerRef.current.contains(e.target)
      ) {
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
    <header className="sticky top-0 z-40 border-b border-stone-border bg-canvas/95 backdrop-blur-md">
      {/* Top sustainability bar */}
      <div className="bg-forest px-4 py-1.5 text-center text-xs font-medium tracking-wide text-canvas">
        Circular fashion marketplace · Earn Rs. wallet credit on every pre-loved piece
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Brand */}
          <div className="flex items-center gap-7">
            <Link
              to="/"
              className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight text-charcoal"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-forest text-xs font-bold text-white">
                R
              </span>
              <span>REWEAR</span>
            </Link>

            {/* Desktop category strip */}
            <nav className="hidden items-center gap-5 lg:flex" aria-label="Primary categories">
              {NAV_CATEGORIES.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleCategoryClick(item.category)}
                  className="text-sm font-medium text-charcoal-soft transition-colors hover:text-forest"
                >
                  {item.label}
                </button>
              ))}
            </nav>
          </div>

          {/* Desktop search */}
          <form onSubmit={handleSearchSubmit} className="hidden max-w-sm flex-1 md:block">
            <div className="relative">
              <svg
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-muted"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.75}
                  d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search vintage jackets, denim, linen..."
                className="w-full rounded-full border border-stone-border bg-white py-2 pl-10 pr-4 text-sm text-charcoal placeholder:text-charcoal-muted transition-colors focus:border-forest focus:outline-none"
              />
            </div>
          </form>

          {/* Right actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/wishlist"
              aria-label="Wishlist"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-border bg-white text-charcoal transition-colors hover:border-forest hover:text-forest"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.75}
                  d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                />
              </svg>
              {wishlistCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-forest px-1 text-[10px] font-bold text-white">
                  {wishlistCount}
                </span>
              )}
            </Link>

            <Link
              to="/cart"
              aria-label="Shopping Bag"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-border bg-white text-charcoal transition-colors hover:border-forest hover:text-forest"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.75}
                  d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
                />
              </svg>
              {cartCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-forest px-1 text-[10px] font-bold text-white">
                  {cartCount}
                </span>
              )}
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
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-stone-border bg-white text-charcoal transition-colors hover:border-forest hover:text-forest"
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.75}
                      d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                    />
                  </svg>
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-terracotta px-1 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div
                    id="navbar-notifications-menu"
                    role="region"
                    aria-label="Notifications"
                    className="absolute right-0 mt-2 w-80 rounded-2xl border border-stone-border bg-white p-3 shadow-editorial-hover"
                  >
                    <div className="flex items-center justify-between border-b border-stone-border pb-2">
                      <span className="font-display text-xs font-bold uppercase tracking-wider text-charcoal">
                        Notifications
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-charcoal-muted hover:text-charcoal"
                      >
                        Close
                      </button>
                    </div>
                    <div className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="py-6 text-center text-xs text-charcoal-muted">
                          You&apos;re all caught up.
                        </p>
                      ) : (
                        notifications.slice(0, 10).map((n) => (
                          <Link
                            key={n._id}
                            to={n.link || "/dashboard"}
                            onClick={() => setNotifOpen(false)}
                            className="block rounded-xl p-2.5 transition-colors hover:bg-canvas-subtle"
                          >
                            <p className="text-xs font-semibold text-charcoal">{n.title}</p>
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

            <Link
              to="/add-item"
              className="hidden rounded-full bg-forest px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-forest-hover sm:inline-flex"
            >
              + Sell Item
            </Link>

            {isAuthenticated ? (
              <div className="relative" ref={profileContainerRef}>
                <button
                  type="button"
                  onClick={() => {
                    const next = !profileMenuOpen;
                    setProfileMenuOpen(next);
                    if (next) setNotifOpen(false);
                  }}
                  className="flex items-center gap-2 rounded-full border border-stone-border bg-white px-2.5 py-1.5 text-sm font-medium text-charcoal transition-colors hover:border-forest"
                  aria-haspopup="menu"
                  aria-expanded={profileMenuOpen}
                  aria-controls="navbar-profile-menu"
                >
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-forest-tint text-xs font-bold text-forest">
                    {user?.name?.charAt(0)?.toUpperCase() || "U"}
                  </span>
                  <span className="hidden max-w-[100px] truncate sm:inline">
                    {user?.name}
                  </span>
                  <span className="hidden rounded-full bg-forest-tint px-2 py-0.5 text-xs font-semibold text-forest md:inline">
                    Rs. {Number(user?.points ?? 0).toLocaleString("en-IN")}
                  </span>
                </button>

                {profileMenuOpen && (
                  <div
                    id="navbar-profile-menu"
                    role="menu"
                    aria-label="Account menu"
                    className="absolute right-0 mt-2 w-56 rounded-2xl border border-stone-border bg-white p-2 shadow-editorial-hover"
                  >
                    <div className="border-b border-stone-border px-3 py-2">
                      <p className="truncate text-sm font-semibold text-charcoal">{user?.name}</p>
                      <p className="truncate text-xs text-charcoal-muted">{user?.email}</p>
                      <p className="mt-1 text-xs font-semibold text-forest">
                        Wallet: Rs. {Number(user?.points ?? 0).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="py-1">
                      <Link
                        to="/dashboard"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block rounded-xl px-3 py-2 text-sm text-charcoal-soft hover:bg-canvas-subtle hover:text-charcoal"
                      >
                        My Wardrobe &amp; Profile
                      </Link>
                      <Link
                        to="/orders"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block rounded-xl px-3 py-2 text-sm text-charcoal-soft hover:bg-canvas-subtle hover:text-charcoal"
                      >
                        Orders &amp; Sales
                      </Link>
                      <Link
                        to="/messages"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block rounded-xl px-3 py-2 text-sm text-charcoal-soft hover:bg-canvas-subtle hover:text-charcoal"
                      >
                        Messages
                      </Link>
                      <Link
                        to="/exchanges"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block rounded-xl px-3 py-2 text-sm text-charcoal-soft hover:bg-canvas-subtle hover:text-charcoal"
                      >
                        Clothing Exchanges
                      </Link>
                      <Link
                        to="/wishlist"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block rounded-xl px-3 py-2 text-sm text-charcoal-soft hover:bg-canvas-subtle hover:text-charcoal"
                      >
                        Wishlist ({wishlistCount})
                      </Link>
                      <Link
                        to="/add-item"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block rounded-xl px-3 py-2 text-sm text-charcoal-soft hover:bg-canvas-subtle hover:text-charcoal"
                      >
                        List a Piece
                      </Link>
                      {isAdmin && (
                        <Link
                          to="/admin"
                          onClick={() => setProfileMenuOpen(false)}
                          className="block rounded-xl px-3 py-2 text-sm font-medium text-forest hover:bg-forest-tint"
                        >
                          Admin Moderation
                        </Link>
                      )}
                    </div>
                    <div className="border-t border-stone-border pt-1">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full rounded-xl px-3 py-2 text-left text-sm font-medium text-terracotta hover:bg-terracotta-tint"
                      >
                        Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link to="/login" className="btn-ghost text-sm">
                  Sign in
                </Link>
                <Link to="/register" className="btn-secondary px-4 py-2 text-xs">
                  Join ReWear
                </Link>
              </div>
            )}

            {/* Mobile menu toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex items-center justify-center rounded-xl border border-stone-border bg-white p-2 text-charcoal lg:hidden"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="navbar-mobile-menu"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                {mobileMenuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Mobile menu & search */}
        {mobileMenuOpen && (
          <div id="navbar-mobile-menu" className="border-t border-stone-border py-4 lg:hidden">
            <form onSubmit={handleSearchSubmit} className="mb-4 md:hidden">
              <input
                type="search"
                aria-label="Search pieces, brands, sizes"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search pieces, brands, sizes..."
                className="input-editorial py-2.5"
              />
            </form>
            <div className="flex flex-wrap gap-2 pb-3">
              {NAV_CATEGORIES.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleCategoryClick(item.category)}
                  className="rounded-full border border-stone-border bg-white px-3.5 py-1.5 text-xs font-medium text-charcoal-soft hover:border-forest hover:text-forest"
                >
                  {item.label}
                </button>
              ))}
            </div>
            {isAuthenticated && (
              <div className="grid grid-cols-2 gap-2 border-t border-stone-border py-3">
                <Link
                  to="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl border border-stone-border bg-white px-3 py-2 text-xs font-semibold text-charcoal-soft hover:border-forest hover:text-forest"
                >
                  Dashboard
                </Link>
                <Link
                  to="/orders"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl border border-stone-border bg-white px-3 py-2 text-xs font-semibold text-charcoal-soft hover:border-forest hover:text-forest"
                >
                  Orders
                </Link>
                <Link
                  to="/messages"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl border border-stone-border bg-white px-3 py-2 text-xs font-semibold text-charcoal-soft hover:border-forest hover:text-forest"
                >
                  Messages
                </Link>
                <Link
                  to="/exchanges"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl border border-stone-border bg-white px-3 py-2 text-xs font-semibold text-charcoal-soft hover:border-forest hover:text-forest"
                >
                  Exchanges
                </Link>
                <Link
                  to="/wishlist"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl border border-stone-border bg-white px-3 py-2 text-xs font-semibold text-charcoal-soft hover:border-forest hover:text-forest"
                >
                  Wishlist ({wishlistCount})
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl border border-forest/30 bg-forest-tint px-3 py-2 text-xs font-semibold text-forest"
                  >
                    Admin Panel
                  </Link>
                )}
              </div>
            )}
            <div className="flex flex-col gap-2 border-t border-stone-border pt-3 sm:hidden">
              <Link
                to="/add-item"
                onClick={() => setMobileMenuOpen(false)}
                className="btn-primary py-2.5 text-center"
              >
                + Sell Item
              </Link>
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-secondary border-terracotta/30 py-2.5 text-center text-xs text-terracotta"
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
                    Register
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
