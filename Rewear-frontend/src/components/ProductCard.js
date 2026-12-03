import React from "react";
import { Link } from "react-router-dom";
import { useWishlist } from "../context/WishlistContext";
import { FALLBACK_ITEM_IMAGE, getImageUrl } from "../utils/image";

function ProductCard({ item }) {
  const { isWishlisted, toggleWishlist } = useWishlist();
  const sellerName = item?.uploader?.name || "ReWear Member";
  const saved = isWishlisted(item._id);
  const coverImage =
    (Array.isArray(item.images) && item.images[0]) || item.imageUrl;

  const handleWishlistClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(item._id);
  };

  return (
    <Link
      to={`/item/${item._id}`}
      className="group block overflow-hidden rounded-2xl border border-stone-border bg-white shadow-editorial transition-all duration-300 hover:-translate-y-1 hover:border-stone-dark hover:shadow-editorial-hover"
    >
      {/* Editorial 4:5 portrait frame */}
      <div className="relative aspect-[4/5] overflow-hidden bg-canvas-subtle">
        <img
          src={getImageUrl(coverImage)}
          alt={item.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          onError={(e) => {
            e.currentTarget.src = FALLBACK_ITEM_IMAGE;
          }}
        />

        {/* Condition pill */}
        {item.condition && (
          <span className="absolute left-3 top-3 rounded-full bg-canvas/90 px-2.5 py-1 text-[11px] font-semibold text-charcoal backdrop-blur-sm">
            {item.condition}
          </span>
        )}

        {/* Wishlist toggle */}
        <button
          type="button"
          onClick={handleWishlistClick}
          aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
          className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm transition-all duration-200 ${
            saved
              ? "border-forest bg-forest text-white shadow-sm"
              : "border-stone-border/80 bg-canvas/90 text-charcoal hover:border-forest hover:text-forest"
          }`}
        >
          <svg
            className="h-4 w-4"
            fill={saved ? "currentColor" : "none"}
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.8}
              d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
            />
          </svg>
        </button>

        {/* Size pill */}
        {item.size && (
          <span className="absolute bottom-3 left-3 rounded-full bg-charcoal/80 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
            Size {item.size}
          </span>
        )}
      </div>

      {/* Card body */}
      <div className="p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-charcoal-muted">
          <span className="truncate font-medium uppercase tracking-wider">
            {item.brand || item.category || "Curated"}
          </span>
          <span className="truncate">@{sellerName.split(" ")[0].toLowerCase()}</span>
        </div>

        <h3 className="mt-1.5 line-clamp-1 font-display text-base font-bold text-charcoal transition-colors group-hover:text-forest">
          {item.title}
        </h3>

        <div className="mt-3 flex items-center justify-between border-t border-stone-border/70 pt-3">
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-base font-bold text-charcoal">
              Rs. {Number(item.price || item.points || 0).toLocaleString("en-IN")}
            </span>
          </div>
          <span className="text-xs font-medium text-charcoal-muted transition-colors group-hover:text-forest">
            View →
          </span>
        </div>
      </div>
    </Link>
  );
}

export default ProductCard;
