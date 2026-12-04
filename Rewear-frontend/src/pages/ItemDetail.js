import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import ProductCard from "../components/ProductCard";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { useWishlist } from "../context/WishlistContext";
import { getImageUrl, getRelatedFallbackImage } from "../utils/image";
import { recordRecentlyViewed } from "../utils/recentlyViewed";

function ItemDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated } = useAuth();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { inCart, addToCart } = useCart();
  const toast = useToast();

  const [item, setItem] = useState(null);
  const [relatedItems, setRelatedItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [imageLoaded, setImageLoaded] = useState(false);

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
    const list =
      Array.isArray(item.images) && item.images.length > 0
        ? item.images
        : item.imageUrl
        ? [item.imageUrl]
        : [];
    return [...new Set(list.filter(Boolean))];
  }, [item]);

  const handlePurchase = () => {
    if (!isAuthenticated) {
      toast.info("Please sign in to purchase this piece.");
      navigate("/login", { state: { from: location } });
      return;
    }
    navigate(`/checkout?buyNow=${encodeURIComponent(id)}&wallet=1`);
  };

  if (loading || !item) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="aspect-[3/4] animate-pulse bg-canvas-subtle lg:col-span-6" />
          <div className="space-y-4 lg:col-span-6">
            <div className="h-3 w-32 animate-pulse bg-canvas-muted" />
            <div className="h-10 w-3/4 animate-pulse bg-canvas-muted" />
            <div className="h-6 w-36 animate-pulse bg-canvas-muted" />
            <div className="h-40 w-full animate-pulse bg-canvas-muted" />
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
    { label: "Category", value: item.category || "Archive" },
    { label: "Silhouette", value: item.type || "Apparel" },
    ...(item.brand ? [{ label: "Maison / Brand", value: item.brand }] : []),
    ...(item.material ? [{ label: "Composition", value: item.material }] : []),
    ...(item.color ? [{ label: "Shade", value: item.color }] : []),
    ...(item.measurements ? [{ label: "Measurements", value: item.measurements }] : []),
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-10 lg:py-14">
      {/* Breadcrumb */}
      <div className="mb-8 flex items-center justify-between border-b border-line pb-4">
        <button
          type="button"
          onClick={() => navigate("/shop")}
          className="text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal-soft transition-colors hover:text-charcoal"
        >
          ← Back to Archive
        </button>

        {item.category && (
          <Link
            to={`/shop?category=${encodeURIComponent(item.category)}`}
            className="text-[11px] font-medium uppercase tracking-[0.16em] text-olive hover:text-charcoal"
          >
            {item.category}
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
        {/* Gallery Column */}
        <div className="lg:col-span-6">
          <div className="relative overflow-hidden border border-line bg-canvas-subtle">
            <div className="aspect-[3/4] w-full">
              <img
                src={getImageUrl(activeImageSrc, item)}
                alt={item.title}
                onLoad={() => setImageLoaded(true)}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = getRelatedFallbackImage(item);
                  setImageLoaded(true);
                }}
                className={`h-full w-full object-cover transition-opacity duration-300 ${
                  imageLoaded ? "opacity-100" : "opacity-0"
                }`}
              />
            </div>

            {!imageLoaded && <div className="absolute inset-0 animate-pulse bg-canvas-muted" />}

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
                  className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center border border-line bg-canvas/90 text-charcoal hover:bg-white"
                >
                  ←
                </button>
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={() =>
                    setActiveImageIdx((prev) =>
                      prev === galleryImages.length - 1 ? 0 : prev + 1
                    )
                  }
                  className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center border border-line bg-canvas/90 text-charcoal hover:bg-white"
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
                  className={`h-20 w-16 shrink-0 overflow-hidden border transition-opacity ${
                    idx === activeImageIdx
                      ? "border-charcoal opacity-100"
                      : "border-line opacity-60 hover:opacity-100"
                  }`}
                >
                  <img
                    src={getImageUrl(imgUrl, item)}
                    alt={`${item.title} view ${idx + 1}`}
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = getRelatedFallbackImage(item);
                    }}
                  />
                </button>
              ))}
            </div>
          )}

          <div className="mt-5 border border-line bg-canvas-subtle px-5 py-3.5 text-xs text-charcoal-soft">
            <span className="font-medium uppercase tracking-[0.14em] text-forest">
              Circular Provenance:
            </span>{" "}
            Keeping this garment in rotation saves ~8.2 kg CO₂e and 2,700 L of water.
          </div>
        </div>

        {/* Details Column */}
        <div className="space-y-7 lg:col-span-6">
          <div className="border-b border-line pb-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-[0.18em] text-olive">
              <span>{item.brand || item.category || "Curated Piece"}</span>
              {typeof item.viewsCount === "number" && (
                <span className="text-charcoal-muted">{item.viewsCount} Views</span>
              )}
            </div>

            <h1 className="mt-2 font-serif text-4xl font-normal leading-tight text-charcoal">
              {item.title}
            </h1>

            <div className="mt-4 flex flex-wrap items-baseline gap-4">
              <span className="font-sans text-2xl font-medium tracking-tight text-charcoal">
                Rs. {formattedPrice}
              </span>
              {item.condition && (
                <span className="border border-line bg-white px-3 py-1 text-[11px] uppercase tracking-[0.14em] text-charcoal-soft">
                  {item.condition}
                </span>
              )}
              {!isAvailable && (
                <span className="border border-terracotta/30 bg-terracotta-tint px-3 py-1 text-[11px] uppercase tracking-[0.14em] text-terracotta">
                  {item.status}
                </span>
              )}
            </div>
          </div>

          {/* Curator Notes */}
          <div>
            <h2 className="eyebrow-editorial">Curator Notes</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-charcoal-soft">
              {item.description || "No additional curator notes provided."}
            </p>
          </div>

          {/* Specs Table */}
          <div className="grid grid-cols-2 border-t border-l border-line">
            {specs.map((spec) => (
              <div
                key={spec.label}
                className="border-b border-r border-line bg-white p-4"
              >
                <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-olive">
                  {spec.label}
                </p>
                <p className="mt-1 text-sm font-medium text-charcoal">{spec.value}</p>
              </div>
            ))}
          </div>

          {/* Tags */}
          {item.tags && item.tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {item.tags.map((tag, idx) => (
                <Link
                  key={`${tag}-${idx}`}
                  to={`/shop?search=${encodeURIComponent(tag)}`}
                  className="border border-line bg-white px-3 py-1 text-[11px] text-charcoal-soft hover:border-charcoal"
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
              className="flex items-center justify-between border border-line bg-white p-4 transition-colors hover:border-charcoal"
            >
              <div>
                <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-olive">
                  From Closet
                </p>
                <p className="mt-0.5 font-serif text-xl text-charcoal">
                  {item.uploader.name || "ReWear Member"}
                </p>
              </div>
              <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-forest">
                View Wardrobe →
              </span>
            </Link>
          )}

          {/* Purchase & Wishlist CTAs */}
          <div className="space-y-3 pt-2">
            {isOwnListing ? (
              <div className="border border-line bg-canvas-subtle p-5 text-center">
                <p className="text-sm font-medium text-charcoal">This piece belongs to your wardrobe</p>
                <Link
                  to="/dashboard"
                  className="mt-2 inline-block text-[11px] font-medium uppercase tracking-[0.14em] text-forest underline underline-offset-4"
                >
                  Manage in My Wardrobe →
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row">
                  {isAvailable ? (
                    inCart(item._id) ? (
                      <Link to="/cart" className="btn-primary flex-1 py-4 text-center">
                        In Bag · Proceed to Checkout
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
                        className="btn-primary flex-1 py-4"
                      >
                        Add to Bag · Rs. {formattedPrice}
                      </button>
                    )
                  ) : (
                    <div className="flex flex-1 items-center justify-center border border-line bg-canvas-subtle px-6 py-4 text-xs uppercase tracking-[0.16em] text-charcoal-muted">
                      Currently Unavailable
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleWishlist(item._id)}
                    className={`inline-flex items-center justify-center gap-2 border px-6 py-4 text-[11px] font-medium uppercase tracking-[0.16em] transition-colors ${
                      saved
                        ? "border-forest bg-forest text-canvas"
                        : "border-charcoal bg-white text-charcoal hover:bg-canvas-subtle"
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
                        strokeWidth={1.4}
                        d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                      />
                    </svg>
                    <span>{saved ? "Saved" : "Save"}</span>
                  </button>
                </div>

                {isAvailable && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={handlePurchase}
                      className="btn-secondary py-3 text-[11px]"
                    >
                      Wallet Buy (Rs. {formattedPrice})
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
                      className="btn-secondary py-3 text-[11px]"
                    >
                      ⇄ Propose Exchange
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
                    className="btn-ghost w-full border border-line py-3 text-[11px]"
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
                    className="space-y-3 border border-line bg-canvas-subtle p-5"
                  >
                    <p className="eyebrow-editorial">Offer From Your Wardrobe</p>
                    {mySwapItems.length === 0 ? (
                      <p className="text-xs text-charcoal-muted">
                        You need at least one approved, available listing to propose a swap.{" "}
                        <Link to="/add-item" className="font-medium text-forest underline">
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
                          placeholder="Optional note regarding fit or shipping"
                          className="input-editorial py-2 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={submittingSwap}
                          className="btn-primary w-full py-2.5 text-[11px]"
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
              <p className="pt-1 text-center text-[11px] uppercase tracking-[0.14em] text-charcoal-muted">
                Wallet Balance: Rs. {Number(user?.points || 0).toLocaleString("en-IN")}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Related Pieces */}
      {relatedItems.length > 0 && (
        <section className="mt-20 border-t border-line pt-14">
          <div className="mb-8 flex items-end justify-between">
            <div>
              <p className="eyebrow-editorial">Curated Companions</p>
              <h2 className="mt-1.5 font-serif text-3xl text-charcoal">
                Further Considerations
              </h2>
            </div>
            <Link
              to={`/shop?category=${encodeURIComponent(item.category || "")}`}
              className="text-[11px] font-medium uppercase tracking-[0.16em] text-forest hover:underline"
            >
              More in {item.category || "catalog"} →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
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
