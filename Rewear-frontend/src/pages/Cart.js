import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { getImageUrl, getRelatedFallbackImage } from "../utils/image";

function Cart() {
  const { cartItems, availableCount, subtotal, loading, removeFromCart } = useCart();
  const navigate = useNavigate();

  const unavailableItems = cartItems.filter(
    (item) => !item.isApproved || item.status !== "available"
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
      <div className="mb-10 flex flex-col justify-between gap-4 border-b border-line pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow-editorial">Shopping Bag</p>
          <h1 className="mt-2 font-serif text-4xl font-normal text-charcoal">
            Curated Selection ({cartItems.length})
          </h1>
          <p className="mt-2 text-sm text-charcoal-muted">
            Each archival garment is singular and reserved upon checkout confirmation.
          </p>
        </div>

        <Link to="/shop" className="btn-secondary px-5 py-2.5 text-[11px]">
          Continue Browsing
        </Link>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[...Array(2)].map((_, idx) => (
            <div key={idx} className="h-32 animate-pulse border border-line bg-white" />
          ))}
        </div>
      ) : cartItems.length === 0 ? (
        <div className="border border-line bg-white p-14 text-center">
          <h2 className="font-serif text-2xl text-charcoal">Your bag is empty</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-charcoal-muted">
            Explore tailored outerwear, natural-fiber staples, and curated pieces from member closets.
          </p>
          <Link to="/shop" className="btn-primary mt-7">
            Discover the Collection
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          <div className="space-y-4 lg:col-span-8">
            {unavailableItems.length > 0 && (
              <div className="border border-terracotta/30 bg-terracotta-tint px-4 py-3 text-xs font-medium text-terracotta">
                Some pieces in your bag are no longer available. Remove them before proceeding to checkout.
              </div>
            )}

            {cartItems.map((item) => {
              const isAvailable = item.isApproved && item.status === "available";
              const cover =
                (Array.isArray(item.images) && item.images[0]) || item.imageUrl;

              return (
                <div
                  key={item._id}
                  className="flex flex-col gap-5 border border-line bg-white p-5 sm:flex-row sm:items-center"
                >
                  <Link
                    to={`/item/${item._id}`}
                    className="h-32 w-24 shrink-0 overflow-hidden border border-line/70 bg-canvas-subtle"
                  >
                    <img
                      src={getImageUrl(cover, item)}
                      alt={item.title}
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getRelatedFallbackImage(item);
                      }}
                    />
                  </Link>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[10px] font-medium uppercase tracking-[0.16em] text-olive">
                      <span>{item.category || "Curated"}</span>
                      {item.size && <span>· Size {item.size}</span>}
                      {item.condition && <span>· {item.condition}</span>}
                    </div>
                    <Link
                      to={`/item/${item._id}`}
                      className="mt-1.5 block truncate font-serif text-2xl text-charcoal hover:text-forest"
                    >
                      {item.title}
                    </Link>
                    <p className="mt-1 text-xs text-charcoal-muted">
                      Seller: {item.uploader?.name || "ReWear Member"}
                    </p>
                    {!isAvailable && (
                      <span className="mt-2 inline-block border border-terracotta/30 bg-terracotta-tint px-2.5 py-0.5 text-[10px] uppercase tracking-[0.14em] text-terracotta">
                        Sold / Unavailable
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                    <span className="font-sans text-base font-medium text-charcoal">
                      Rs. {Number(item.points || 0).toLocaleString("en-IN")}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item._id)}
                      className="text-[11px] font-medium uppercase tracking-[0.14em] text-terracotta hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Summary Sidebar */}
          <aside className="border border-line bg-white p-7 lg:col-span-4">
            <h2 className="font-serif text-2xl text-charcoal">Order Summary</h2>

            <div className="mt-5 space-y-3 border-b border-line pb-5 text-sm">
              <div className="flex justify-between text-charcoal-soft">
                <span>Available pieces ({availableCount})</span>
                <span>Rs. {subtotal.toLocaleString("en-IN")}</span>
              </div>
              <div className="flex justify-between text-charcoal-soft">
                <span>Complimentary delivery</span>
                <span className="font-medium text-forest">Included</span>
              </div>
            </div>

            <div className="mt-5 flex items-baseline justify-between">
              <span className="text-xs font-medium uppercase tracking-[0.16em] text-charcoal">
                Total
              </span>
              <span className="font-sans text-2xl font-medium text-charcoal">
                Rs. {subtotal.toLocaleString("en-IN")}
              </span>
            </div>

            <button
              type="button"
              disabled={availableCount === 0 || unavailableItems.length > 0}
              onClick={() => navigate("/checkout")}
              className="btn-primary mt-7 w-full py-4"
            >
              Proceed to Checkout
            </button>

            <p className="mt-4 text-center text-[11px] leading-relaxed text-charcoal-muted">
              Settle with Razorpay (UPI, Cards, Netbanking) or apply your REWEAR wallet balance.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}

export default Cart;
