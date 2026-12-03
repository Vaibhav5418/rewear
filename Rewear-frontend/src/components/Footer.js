import React from "react";
import { Link } from "react-router-dom";

function Footer() {
  return (
    <footer className="border-t border-stone-border bg-charcoal text-canvas">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-forest-light text-xs font-bold text-white">
                R
              </span>
              <span>REWEAR</span>
            </div>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-canvas-muted">
              A circular second-hand fashion marketplace built to keep thoughtfully made
              garments in rotation longer and reduce textile waste.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-canvas-muted">
              Marketplace
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link to="/" className="text-canvas/85 transition-colors hover:text-white">
                  Browse All Pieces
                </Link>
              </li>
              <li>
                <Link to="/?category=Women" className="text-canvas/85 transition-colors hover:text-white">
                  Women
                </Link>
              </li>
              <li>
                <Link to="/?category=Men" className="text-canvas/85 transition-colors hover:text-white">
                  Men
                </Link>
              </li>
              <li>
                <Link to="/add-item" className="text-canvas/85 transition-colors hover:text-white">
                  Sell a Garment
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-canvas-muted">
              Account
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link to="/dashboard" className="text-canvas/85 transition-colors hover:text-white">
                  My Wardrobe
                </Link>
              </li>
              <li>
                <Link to="/login" className="text-canvas/85 transition-colors hover:text-white">
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/register" className="text-canvas/85 transition-colors hover:text-white">
                  Create Account
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-canvas-muted sm:flex-row">
          <p>© {new Date().getFullYear()} ReWear. Circular fashion for everyday wardrobes.</p>
          <p>Verified pre-loved garments · Circular wallet &amp; curated resale</p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
