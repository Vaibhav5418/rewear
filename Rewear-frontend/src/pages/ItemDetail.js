import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import ProductCard from "../components/ProductCard";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { useWishlist } from "../context/WishlistContext";
import { FALLBACK_ITEM_IMAGE, getImageUrl } from "../utils/image";
import { recordRecentlyViewed } from "../utils/recentlyViewed";

function ItemDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, refreshUser } = useAuth();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { inCart, addToCart } = useCart();
  const toast = useToast();

  const [item, setItem] = useState(null);
  const [relatedItems, setRelatedItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [isPurchasing, setIsPurchasing] = useState(false);

  const [swapOpen, setSwapOpen] = useState(false);
  const [mySwapItems, setMySwapItems] = useState([]);
  const [selectedOfferId, setSelectedOfferId] = useState("");
  const [swapMessage, setSwapMessage] = useState("");
  const [submittingSwap, setSubmittingSwap] = useState(false);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setImageLoaded(false);
    setActiveImageIdx(0);

    Promise.all([
      api.get(`/items/${id}`),
      api.get(`/items/${id}/related`).catch(() => ({ data: [] })),
    ])
      .then(([itemRes, relatedRes]) => {
        if (!isMounted) return;
        setItem(itemRes.data);
        recordRecentlyViewed(itemRes.data);
        setRelatedItems(Array.isArray(relatedRes.data) ? relatedRes.data : []);
      })
      .catch((err) => {
        if (!isMounted) return;
        toast.error(getErrorMessage(err, "Item not found or unavailable."));
        navigate("/shop");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id, navigate, toast]);

  const galleryImages = useMemo(() => {
    if (!item) return [];
    const list = Array.isArray(item.images) && item.images.length > 0
      ? item.images
      : item.imageUrl
      ? [item.imageUrl]
      : [];
    return [...new Set(list.filter(Boolean))];
  }, [item]);

  const handlePurchase = async () => {
    if (!isAuthenticated) {
      toast.info("Please sign in to purchase this piece.");
      navigate("/login", { state: { from: location } });
      return;
    }

    setIsPurchasing(true);
    try {
      const res = await api.post(`/items/swap/${id}`, { type: "redeem" });
      await refreshUser();
      toast.success(
        `Purchase successful! Rs. ${Number(res.data.pointsDeducted || 0).toLocaleString("en-IN")} deducted from wallet.`
      );
      navigate("/dashboard");
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to complete purchase."));
    } finally {
      setIsPurchasing(false);
    }
  };

  if (loading || !item) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="aspect-[4/5] animate-pulse rounded-3xl bg-canvas-muted lg:col-span-6" />
          <div className="space-y-4 lg:col-span-6">
            <div className="h-4 w-32 animate-pulse rounded bg-canvas-muted" />
            <div className="h-10 w-3/4 animate-pulse rounded bg-canvas-muted" />
            <div className="h-8 w-40 animate-pulse rounded bg-canvas-muted" />
            <div className="h-32 w-full animate-pulse rounded-2xl bg-canvas-muted" />
          </div>
        </div>
      </div>
    );
  }

  const currentUserId = user?._id || user?.id;
  const uploaderId = item.uploader?._id || item.uploader;
  const isOwnListing = Boolean(currentUserId && uploaderId && currentUserId === uploaderId);
  const formattedPrice = Number(item.price || item.points || 0).toLocaleString("en-IN");
  const isAvailable = item.status === "available" && item.isApproved;
  const saved = isWishlisted(item._id);
  const activeImageSrc = galleryImages[activeImageIdx] || item.imageUrl;

  const specs = [
    { label: "Size", value: item.size || "Not specified" },
    { label: "Condition", value: item.condition || "Pre-loved" },
    { label: "Category", value: item.category || "General" },
    { label: "Garment Type", value: item.type || "Apparel" },
    ...(item.brand ? [{ label: "Brand", value: item.brand }] : []),
    ...(item.material ? [{ label: "Material", value: item.material }] : []),
    ...(item.color ? [{ label: "Color", value: item.color }] : []),
    ...(item.measurements ? [{ label: "Measurements", value: item.measurements }] : []),
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      {/* Breadcrumb */}
      <div className="mb-6 flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate("/shop")}
          className="inline-flex items-center gap-2 text-sm font-semibold text-charcoal-soft transition-colors hover:text-forest"
        >
          <span>←</span>
          <span>Back to Catalog</span>
        </button>

        {item.category && (
          <Link
            to={`/shop?category=${encodeURIComponent(item.category)}`}
            className="rounded-full border border-stone-border bg-white px-3.5 py-1 text-xs font-semibold text-charcoal-soft transition-colors hover:border-forest hover:text-forest"
          >
            {item.category}
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
        {/* Gallery Column */}
        <div className="lg:col-span-6">
          <div className="relative overflow-hidden rounded-3xl border border-stone-border bg-canvas-subtle shadow-editorial">
            <div className="aspect-[4/5] w-full">
              <img
                src={getImageUrl(activeImageSrc)}
                alt={item.title}
                onLoad={() => setImageLoaded(true)}
                onError={(e) => {
                  e.currentTarget.src = FALLBACK_ITEM_IMAGE;
                  setImageLoaded(true);
                }}
                className={`h-full w-full object-cover transition-opacity duration-300 ${
                  imageLoaded ? "opacity-100" : "opacity-0"
                }`}
              />
            </div>

            {!imageLoaded && (
              <div className="absolute inset-0 animate-pulse bg-canvas-muted" />
            )}

            <span
              className={`absolute left-4 top-4 rounded-full px-3.5 py-1 text-xs font-semibold backdrop-blur-sm ${
                isAvailable ? "bg-forest text-white" : "bg-charcoal/85 text-white"
              }`}
            >
              {isAvailable
                ? "Available"
                : !item.isApproved
                ? "Pending Review"
                : item.status === "redeemed" || item.status === "sold"
                ? "Sold"
                : item.status}
            </span>

            {galleryImages.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={() =>
                    setActiveImageIdx((prev) =>
                      prev === 0 ? galleryImages.length - 1 : prev - 1
                    )
                  }
                  className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-canvas/90 text-charcoal shadow-sm backdrop-blur-sm hover:bg-white"
                >
                  ←
                </button>
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={() =>
                    setActiveImageIdx((prev) => (prev + 1) % galleryImages.length)
                  }
                  className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-canvas/90 text-charcoal shadow-sm backdrop-blur-sm hover:bg-white"
                >
                  →
                </button>
              </>
            )}
          </div>

          {galleryImages.length > 1 && (
            <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
              {galleryImages.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => {
                    setImageLoaded(false);
                    setActiveImageIdx(idx);
                  }}
                  className={`h-20 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition-all ${
                    idx === activeImageIdx
                      ? "border-forest shadow-sm"
                      : "border-stone-border opacity-70 hover:opacity-100"
                  }`}
                >
                  <img
                    src={getImageUrl(imgUrl)}
                    alt={`${item.title} view ${idx + 1}`}
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      e.currentTarget.src = FALLBACK_ITEM_IMAGE;
                    }}
                  />
                </button>
              ))}
            </div>
          )}

          <div className="mt-4 rounded-2xl border border-forest/20 bg-forest-tint/70 px-4 py-3 text-xs text-forest">
            <span className="font-semibold">Circular Impact:</span> Choosing this pre-loved
            garment keeps textiles in rotation and saves an estimated ~8 kg of CO₂e.
          </div>
        </div>

        {/* Details Column */}
        <div className="space-y-6 lg:col-span-6">
          <div className="border-b border-stone-border pb-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-forest">
                <span>{item.brand || item.category || "Curated Piece"}</span>
                {item.type && (
                  <>
                    <span className="text-stone-dark">•</span>
                    <span className="text-charcoal-muted">{item.type}</span>
                  </>
                )}
              </div>
              {typeof item.viewsCount === "number" && (
                <span className="text-xs text-charcoal-muted">
                  {item.viewsCount} views
                </span>
              )}
            </div>

            <h1 className="mt-2 font-display text-3xl font-extrabold leading-tight text-charcoal sm:text-4xl">
              {item.title}
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="font-display text-3xl font-extrabold text-charcoal">
                Rs. {formattedPrice}
              </span>
              {item.condition && (
                <span className="rounded-full border border-stone-border bg-canvas-subtle px-3 py-1 text-xs font-semibold text-charcoal-soft">
                  Condition: {item.condition}
                </span>
              )}
            </div>
          </div>

          {/* Specs Grid */}
          <div className="grid grid-cols-2 gap-3">
            {specs.map((spec) => (
              <div
                key={spec.label}
                className="rounded-2xl border border-stone-border bg-white p-4"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-charcoal-muted">
                  {spec.label}
                </p>
                <p className="mt-1 font-display text-sm font-bold text-charcoal">
                  {spec.value}
                </p>
              </div>
            ))}
          </div>

          {/* Description */}
          <div className="rounded-2xl border border-stone-border bg-white p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
              Curator Notes &amp; Description
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-charcoal-soft">
              {item.description || "No additional notes provided by the seller."}
            </p>
          </div>

          {/* Tags */}
          {item.tags && item.tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {item.tags.map((tag, idx) => (
                <Link
                  key={`${tag}-${idx}`}
                  to={`/shop?search=${encodeURIComponent(tag)}`}
                  className="rounded-full border border-stone-border bg-canvas-subtle px-3 py-1 text-xs font-medium text-charcoal-soft transition-colors hover:border-forest hover:text-forest"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}

          {/* Seller Card */}
          {item.uploader && (
            <Link
              to={`/seller/${uploaderId}`}
              className="flex items-center justify-between rounded-2xl border border-stone-border bg-white p-4 transition-colors hover:border-forest"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-forest-tint font-display text-base font-bold text-forest">
                  {item.uploader.name?.charAt(0)?.toUpperCase() || "S"}
                </div>
                <div>
                  <p className="text-xs text-charcoal-muted">Listed by</p>
                  <p className="font-display text-sm font-bold text-charcoal">
                    {item.uploader.name || "ReWear Member"}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-canvas-subtle px-3 py-1 text-xs font-semibold text-forest">
                View Closet →
              </span>
            </Link>
          )}

          {/* Purchase & Wishlist CTAs */}
          <div className="space-y-3 pt-2">
            {isOwnListing ? (
              <div className="rounded-2xl border border-stone-border bg-canvas-subtle p-4 text-center">
                <p className="text-sm font-semibold text-charcoal">
                  This is your listing
                </p>
                <Link
                  to="/dashboard"
                  className="mt-2 inline-block text-xs font-semibold text-forest hover:underline"
                >
                  Manage in My Wardrobe →
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row">
                  {isAvailable ? (
                    inCart(item._id) ? (
                      <Link to="/cart" className="btn-primary flex-1 py-4 text-center text-base">
                        In Bag · Go to Checkout
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!isAuthenticated) {
                            toast.info("Please sign in to add items to your bag.");
                            navigate("/login", { state: { from: location } });
                            return;
                          }
                          await addToCart(item._id);
                        }}
                        className="btn-primary flex-1 py-4 text-base"
                      >
                        Add to Bag · Rs. {formattedPrice}
                      </button>
                    )
                  ) : (
                    <div className="flex flex-1 items-center justify-center rounded-full border border-stone-border bg-canvas-subtle px-6 py-4 text-sm font-medium text-charcoal-muted">
                      Currently Unavailable
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleWishlist(item._id)}
                    className={`inline-flex items-center justify-center gap-2 rounded-full border px-6 py-4 text-sm font-semibold transition-colors ${
                      saved
                        ? "border-forest bg-forest-tint text-forest"
                        : "border-stone-dark bg-white text-charcoal hover:border-forest hover:text-forest"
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
                    <span>{saved ? "Saved" : "Save"}</span>
                  </button>
                </div>

                {isAvailable && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={handlePurchase}
                      disabled={isPurchasing}
                      className="btn-secondary py-3 text-xs"
                    >
                      {isPurchasing
                        ? "Processing..."
                        : `Wallet Buy (Rs. ${formattedPrice})`}
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        if (!isAuthenticated) {
                          toast.info("Please sign in to propose an exchange.");
                          navigate("/login", { state: { from: location } });
                          return;
                        }
                        const next = !swapOpen;
                        setSwapOpen(next);
                        if (next && mySwapItems.length === 0) {
                          try {
                            const res = await api.get("/items/user");
                            const eligible = (res.data || []).filter(
                              (entry) => entry.isApproved && entry.status === "available"
                            );
                            setMySwapItems(eligible);
                            if (eligible[0]) setSelectedOfferId(eligible[0]._id);
                          } catch {
                            // Ignore
                          }
                        }
                      }}
                      className="btn-secondary py-3 text-xs"
                    >
                      ⇄ Propose Clothing Swap
                    </button>
                  </div>
                )}

                {item.uploader && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAuthenticated) {
                        toast.info("Please sign in to message the seller.");
                        navigate("/login", { state: { from: location } });
                        return;
                      }
                      navigate(
                        `/messages?to=${uploaderId}&name=${encodeURIComponent(
                          item.uploader.name || "Seller"
                        )}&item=${item._id}&itemTitle=${encodeURIComponent(item.title)}`
                      );
                    }}
                    className="btn-ghost w-full border border-stone-border py-2.5 text-xs"
                  >
                    Message {item.uploader.name || "Seller"}
                  </button>
                )}

                {swapOpen && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!selectedOfferId) {
                        toast.error("Select one of your available pieces to offer.");
                        return;
                      }
                      setSubmittingSwap(true);
                      try {
                        await api.post("/swaps", {
                          requestedItemId: item._id,
                          offeredItemId: selectedOfferId,
                          message: swapMessage,
                        });
                        toast.success("Exchange proposal sent!");
                        setSwapOpen(false);
                        setSwapMessage("");
                      } catch (err) {
                        toast.error(getErrorMessage(err, "Failed to propose swap."));
                      } finally {
                        setSubmittingSwap(false);
                      }
                    }}
                    className="space-y-3 rounded-2xl border border-stone-border bg-canvas p-4"
                  >
                    <p className="text-xs font-bold text-charcoal">
                      Offer one of your live pieces in exchange:
                    </p>
                    {mySwapItems.length === 0 ? (
                      <p className="text-xs text-charcoal-muted">
                        You need at least one approved, available listing to propose a swap.{" "}
                        <Link to="/add-item" className="font-semibold text-forest underline">
                          List a piece
                        </Link>
                      </p>
                    ) : (
                      <>
                        <select
                          value={selectedOfferId}
                          onChange={(e) => setSelectedOfferId(e.target.value)}
                          className="input-editorial py-2 text-xs"
                        >
                          {mySwapItems.map((mine) => (
                            <option key={mine._id} value={mine._id}>
                              {mine.title} (Rs. {mine.points})
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={swapMessage}
                          onChange={(e) => setSwapMessage(e.target.value)}
                          placeholder="Optional note (e.g. happy to cover shipping)"
                          className="input-editorial py-2 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={submittingSwap}
                          className="btn-primary w-full py-2.5 text-xs"
                        >
                          {submittingSwap ? "Sending Proposal..." : "Send Swap Proposal"}
                        </button>
                      </>
                    )}
                  </form>
                )}
              </div>
            )}

            {isAvailable && !isOwnListing && isAuthenticated && (
              <p className="text-center text-xs text-charcoal-muted">
                Available Wallet Balance:{" "}
                <span className="font-semibold text-charcoal">
                  Rs. {Number(user?.points || 0).toLocaleString("en-IN")}
                </span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Related Pieces */}
      {relatedItems.length > 0 && (
        <section className="mt-16 border-t border-stone-border pt-12">
          <div className="mb-6 flex items-end justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-forest">
                Curated For You
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-charcoal">
                You May Also Love
              </h2>
            </div>
            <Link
              to={`/shop?category=${encodeURIComponent(item.category || "")}`}
              className="text-sm font-semibold text-forest hover:underline"
            >
              More in {item.category || "catalog"} →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {relatedItems.map((rel) => (
              <ProductCard key={rel._id} item={rel} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default ItemDetail;
