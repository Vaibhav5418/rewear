import React from "react";
import { Link } from "react-router-dom";
import ProductCard from "../components/ProductCard";
import { useWishlist } from "../context/WishlistContext";

function Wishlist() {
  const { wishlistItems, loading } = useWishlist();

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
      <div className="mb-10 flex flex-col justify-between gap-4 border-b border-line pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow-editorial">Saved Archive</p>
          <h1 className="mt-2 font-serif text-4xl font-normal text-charcoal">
            Your Wishlist
          </h1>
          <p className="mt-2 text-sm text-charcoal-muted">
            One-of-a-kind pieces saved for consideration.
          </p>
        </div>

        <Link to="/shop" className="btn-secondary px-5 py-2.5 text-[11px]">
          Continue Browsing
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, idx) => (
            <div key={idx}>
              <div className="aspect-[3/4] animate-pulse border border-line bg-canvas-subtle" />
              <div className="mt-3 space-y-2">
                <div className="h-4 w-2/3 animate-pulse bg-canvas-muted" />
                <div className="h-3 w-1/3 animate-pulse bg-canvas-muted" />
              </div>
            </div>
          ))}
        </div>
      ) : wishlistItems.length === 0 ? (
        <div className="border border-line bg-white p-14 text-center">
          <h2 className="font-serif text-2xl text-charcoal">No saved pieces yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-charcoal-muted">
            Bookmark any garment while browsing the collection to revisit it here.
          </p>
          <Link to="/shop" className="btn-primary mt-7">
            Discover the Collection
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {wishlistItems.map((item) => (
            <ProductCard key={item._id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}

export default Wishlist;
