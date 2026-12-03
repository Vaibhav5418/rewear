import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useCart } from "../context/CartContext";
import { FALLBACK_ITEM_IMAGE, getImageUrl } from "../utils/image";

function Cart() {
  const { cartItems, availableCount, subtotal, loading, removeFromCart } = useCart();
  const navigate = useNavigate();

  const unavailableItems = cartItems.filter(
    (item) => !item.isApproved || item.status !== "available"
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-stone-border pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-forest">
            Shopping Bag
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-charcoal">
            Your Curated Bag ({cartItems.length})
          </h1>
          <p className="mt-1 text-sm text-charcoal-muted">
            Each garment on ReWear is one-of-a-kind and reserved at checkout.
          </p>
        </div>

        <Link to="/shop" className="btn-secondary px-5 py-2.5 text-xs">
          Continue Shopping
        </Link>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[...Array(2)].map((_, idx) => (
            <div
              key={idx}
              className="h-32 animate-pulse rounded-2xl border border-stone-border bg-white"
            />
          ))}
        </div>
      ) : cartItems.length === 0 ? (
        <div className="rounded-3xl border border-stone-border bg-white p-12 text-center shadow-editorial">
          <h2 className="font-display text-xl font-bold text-charcoal">
            Your bag is empty
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-charcoal-muted">
            Discover vintage denim, tailored coats, and everyday essentials from community closets.
          </p>
          <Link to="/shop" className="btn-primary mt-6">
            Explore Catalog
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          <div className="space-y-4 lg:col-span-8">
            {unavailableItems.length > 0 && (
              <div className="rounded-2xl border border-terracotta/30 bg-terracotta-tint px-4 py-3 text-xs font-medium text-terracotta">
                Some pieces in your bag are no longer available. Please remove them before checking out.
              </div>
            )}

            {cartItems.map((item) => {
              const isAvailable = item.isApproved && item.status === "available";
              const cover =
                (Array.isArray(item.images) && item.images[0]) || item.imageUrl;

              return (
                <div
                  key={item._id}
                  className="flex flex-col gap-4 rounded-2xl border border-stone-border bg-white p-4 shadow-editorial sm:flex-row sm:items-center"
                >
                  <Link
                    to={`/item/${item._id}`}
                    className="h-28 w-24 shrink-0 overflow-hidden rounded-xl border border-stone-border bg-canvas-subtle"
                  >
                    <img
                      src={getImageUrl(cover)}
                      alt={item.title}
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_ITEM_IMAGE;
                      }}
                    />
                  </Link>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-charcoal-muted">
                      <span>{item.category || "Curated"}</span>
                      {item.size && <span>· Size {item.size}</span>}
                      {item.condition && <span>· {item.condition}</span>}
                    </div>
                    <Link
                      to={`/item/${item._id}`}
                      className="mt-1 block truncate font-display text-base font-bold text-charcoal hover:text-forest"
                    >
                      {item.title}
                    </Link>
                    <p className="mt-1 text-xs text-charcoal-muted">
                      Seller: {item.uploader?.name || "ReWear Member"}
                    </p>
                    {!isAvailable && (
                      <span className="mt-2 inline-block rounded-full bg-terracotta-tint px-2.5 py-0.5 text-[11px] font-semibold text-terracotta">
                        Sold / Unavailable
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                    <span className="font-display text-lg font-extrabold text-charcoal">
                      Rs. {Number(item.points || 0).toLocaleString("en-IN")}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item._id)}
                      className="text-xs font-semibold text-terracotta hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Summary Sidebar */}
          <aside className="rounded-3xl border border-stone-border bg-white p-6 shadow-editorial lg:col-span-4">
            <h2 className="font-display text-lg font-bold text-charcoal">
              Order Summary
            </h2>

            <div className="mt-4 space-y-3 border-b border-stone-border pb-4 text-sm">
              <div className="flex justify-between text-charcoal-soft">
                <span>Available pieces ({availableCount})</span>
                <span>Rs. {subtotal.toLocaleString("en-IN")}</span>
              </div>
              <div className="flex justify-between text-charcoal-soft">
                <span>Carbon-neutral shipping</span>
                <span className="font-semibold text-forest">Free</span>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between">
              <span className="font-display text-base font-bold text-charcoal">
                Total
              </span>
              <span className="font-display text-2xl font-extrabold text-charcoal">
                Rs. {subtotal.toLocaleString("en-IN")}
              </span>
            </div>

            <button
              type="button"
              disabled={availableCount === 0 || unavailableItems.length > 0}
              onClick={() => navigate("/checkout")}
              className="btn-primary mt-6 w-full py-3.5"
            >
              Proceed to Checkout
            </button>

            <p className="mt-3 text-center text-[11px] text-charcoal-muted">
              Pay securely with Razorpay (UPI, Cards, Netbanking) or apply your ReWear wallet balance.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}

export default Cart;
