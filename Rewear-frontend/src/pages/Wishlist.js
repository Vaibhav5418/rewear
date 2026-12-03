import React from "react";
import { Link } from "react-router-dom";
import ProductCard from "../components/ProductCard";
import { useWishlist } from "../context/WishlistContext";

function Wishlist() {
  const { wishlistItems, loading } = useWishlist();

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-stone-border pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-forest">
            Saved Wardrobe
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-charcoal">
            Your Wishlist
          </h1>
          <p className="mt-1 text-sm text-charcoal-muted">
            Curated pieces you&apos;ve saved for later. Each item is one-of-a-kind.
          </p>
        </div>

        <Link to="/shop" className="btn-secondary px-5 py-2.5 text-xs">
          Continue Shopping
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-2xl border border-stone-border bg-white"
            >
              <div className="aspect-[4/5] animate-pulse bg-canvas-muted" />
              <div className="space-y-3 p-4">
                <div className="h-4 w-2/3 animate-pulse rounded bg-canvas-muted" />
                <div className="h-4 w-1/3 animate-pulse rounded bg-canvas-muted" />
              </div>
            </div>
          ))}
        </div>
      ) : wishlistItems.length === 0 ? (
        <div className="rounded-3xl border border-stone-border bg-white p-12 text-center shadow-editorial">
          <h2 className="font-display text-xl font-bold text-charcoal">
            No saved pieces yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-charcoal-muted">
            Tap the heart icon on any garment while browsing to keep track of your favorites.
          </p>
          <Link to="/shop" className="btn-primary mt-6">
            Explore Storefront
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {wishlistItems.map((item) => (
            <ProductCard key={item._id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}

export default Wishlist;
