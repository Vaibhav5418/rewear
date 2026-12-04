import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useToast } from "../context/ToastContext";

function Footer() {
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);

  const handleSubscribe = (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail("");
    toast.success("Welcome to the REWEAR Editorial Dispatch.");
  };

  return (
    <footer className="border-t border-line bg-canvas-subtle text-charcoal">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-10 lg:py-20">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          {/* Brand & Newsletter */}
          <div className="lg:col-span-5">
            <Link
              to="/"
              className="font-serif text-2xl font-medium tracking-[0.26em] text-charcoal"
            >
              REWEAR
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-charcoal-soft">
              A quiet circular fashion house dedicated to enduring craftsmanship, archival
              tailoring, and garments designed to outlast seasons.
            </p>

            <form onSubmit={handleSubscribe} className="mt-8 max-w-sm">
              <label
                htmlFor="footer-newsletter"
                className="block text-[10px] font-medium uppercase tracking-[0.2em] text-olive"
              >
                Editorial Dispatch
              </label>
              <div className="mt-2.5 flex border-b border-charcoal/40 pb-1.5 focus-within:border-charcoal">
                <input
                  id="footer-newsletter"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full bg-transparent text-sm text-charcoal placeholder:text-charcoal-muted focus:outline-none"
                />
                <button
                  type="submit"
                  className="shrink-0 pl-3 text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal transition-colors hover:text-forest"
                >
                  {subscribed ? "Joined" : "Subscribe"}
                </button>
              </div>
              <p className="mt-2 text-[11px] text-charcoal-muted">
                Curated drops, provenance stories, and private archive invitations.
              </p>
            </form>
          </div>

          {/* Navigation Columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
            <div>
              <h3 className="text-[10px] font-medium uppercase tracking-[0.2em] text-olive">
                Collections
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-charcoal-soft">
                <li>
                  <Link to="/shop" className="transition-colors hover:text-charcoal">
                    All Pieces
                  </Link>
                </li>
                <li>
                  <Link to="/shop?gender=Women" className="transition-colors hover:text-charcoal">
                    Women&apos;s Edit
                  </Link>
                </li>
                <li>
                  <Link to="/shop?gender=Men" className="transition-colors hover:text-charcoal">
                    Men&apos;s Edit
                  </Link>
                </li>
                <li>
                  <Link to="/shop?category=Outerwear" className="transition-colors hover:text-charcoal">
                    Outerwear
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-[10px] font-medium uppercase tracking-[0.2em] text-olive">
                Circular Atelier
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-charcoal-soft">
                <li>
                  <Link to="/add-item" className="transition-colors hover:text-charcoal">
                    Sell Your Style
                  </Link>
                </li>
                <li>
                  <Link to="/exchanges" className="transition-colors hover:text-charcoal">
                    Garment Exchanges
                  </Link>
                </li>
                <li>
                  <Link to="/wishlist" className="transition-colors hover:text-charcoal">
                    Saved Archive
                  </Link>
                </li>
                <li>
                  <Link to="/cart" className="transition-colors hover:text-charcoal">
                    Shopping Bag
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-[10px] font-medium uppercase tracking-[0.2em] text-olive">
                Member Account
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-charcoal-soft">
                <li>
                  <Link to="/dashboard" className="transition-colors hover:text-charcoal">
                    My Wardrobe
                  </Link>
                </li>
                <li>
                  <Link to="/orders" className="transition-colors hover:text-charcoal">
                    Orders &amp; Sales
                  </Link>
                </li>
                <li>
                  <Link to="/messages" className="transition-colors hover:text-charcoal">
                    Messages
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="transition-colors hover:text-charcoal">
                    Sign In
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-line pt-6 text-xs text-charcoal-muted sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} REWEAR. Considered Circular Fashion.</p>
          <p className="tracking-wide">Verified provenance · Circular wallet · Archival resale</p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
