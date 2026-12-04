import React from "react";
import { Link } from "react-router-dom";
import { useWishlist } from "../context/WishlistContext";
import { getImageUrl, getRelatedFallbackImage } from "../utils/image";

function ProductCard({ item }) {
  const { isWishlisted, toggleWishlist } = useWishlist();
  const saved = isWishlisted(item._id);
  const coverImage =
    (Array.isArray(item.images) && item.images[0]) || item.imageUrl;

  const handleWishlistClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(item._id);
  };

  return (
    <Link to={`/item/${item._id}`} className="group block">
      {/* Gallery 3:4 portrait frame */}
      <div className="relative aspect-[3/4] overflow-hidden border border-line/70 bg-canvas-subtle">
        <img
          src={getImageUrl(coverImage, item)}
          alt={item.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = getRelatedFallbackImage(item);
          }}
        />

        {/* Subtle minimalist wishlist toggle */}
        <button
          type="button"
          onClick={handleWishlistClick}
          aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
          className={`absolute right-3 top-3 flex h-8 w-8 items-center justify-center border transition-all duration-200 ${
            saved
              ? "border-forest bg-forest text-white opacity-100"
              : "border-line bg-canvas/90 text-charcoal opacity-80 hover:opacity-100"
          }`}
        >
          <svg
            className="h-3.5 w-3.5"
            fill={saved ? "currentColor" : "none"}
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.4}
              d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
            />
          </svg>
        </button>
      </div>

      {/* Editorial caption block */}
      <div className="pt-3.5">
        <div className="flex items-center justify-between gap-2 text-[10px] font-medium uppercase tracking-[0.16em] text-olive">
          <span className="truncate">{item.brand || item.category || "Curated Archive"}</span>
          {item.size && <span className="shrink-0 text-charcoal-muted">Size {item.size}</span>}
        </div>

        <h3 className="mt-1 line-clamp-1 font-serif text-lg font-normal text-charcoal transition-colors group-hover:text-forest">
          {item.title}
        </h3>

        <div className="mt-1 flex items-center justify-between text-xs text-charcoal-soft">
          <span className="font-medium tracking-wide text-charcoal">
            Rs. {Number(item.price || item.points || 0).toLocaleString("en-IN")}
          </span>
          {item.condition && (
            <span className="text-[11px] text-charcoal-muted">{item.condition}</span>
          )}
        </div>
      </div>
    </Link>
  );
}

export default ProductCard;
