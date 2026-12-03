import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import ProductCard from "../components/ProductCard";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

function StarRow({ rating }) {
  return (
    <div className="flex items-center gap-0.5 text-forest" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <svg
          key={star}
          className={`h-4 w-4 ${star <= Math.round(rating) ? "fill-current" : "text-stone-dark"}`}
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
    </div>
  );
}

function SellerProfile() {
  const { id } = useParams();
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();

  const [seller, setSeller] = useState(null);
  const [listings, setListings] = useState([]);
  const [stats, setStats] = useState({ activeCount: 0, soldCount: 0 });
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  const [ratingInput, setRatingInput] = useState(5);
  const [commentInput, setCommentInput] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadProfileAndReviews = useCallback(async () => {
    setLoading(true);
    try {
      const [profileRes, reviewsRes] = await Promise.all([
        api.get(`/users/profile/${id}`),
        api.get(`/reviews/seller/${id}`),
      ]);
      setSeller(profileRes.data.seller);
      setListings(profileRes.data.listings || []);
      setStats(profileRes.data.stats || { activeCount: 0, soldCount: 0 });
      setReviews(reviewsRes.data.reviews || []);
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to load seller storefront."));
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    loadProfileAndReviews();
  }, [loadProfileAndReviews]);

  const currentUserId = user?._id || user?.id;
  const isOwnProfile = Boolean(currentUserId && currentUserId === id);

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      const res = await api.post(`/reviews/seller/${id}`, {
        rating: ratingInput,
        comment: commentInput,
      });
      toast.success("Thank you for your review!");
      setCommentInput("");
      if (res.data.summary) {
        setSeller((prev) => (prev ? { ...prev, ...res.data.summary } : prev));
      }
      const reviewsRes = await api.get(`/reviews/seller/${id}`);
      setReviews(reviewsRes.data.reviews || []);
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to submit review."));
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-44 animate-pulse rounded-3xl border border-stone-border bg-white" />
      </div>
    );
  }

  if (!seller) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-charcoal">Seller not found</h1>
        <Link to="/shop" className="btn-primary mt-6">
          Browse Catalog
        </Link>
      </div>
    );
  }

  const joinedYear = seller.createdAt
    ? new Date(seller.createdAt).getFullYear()
    : new Date().getFullYear();

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
      {/* Seller Banner */}
      <div className="rounded-3xl border border-stone-border bg-white p-6 shadow-editorial sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-forest font-display text-2xl font-extrabold text-white">
              {seller.name?.charAt(0)?.toUpperCase() || "S"}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl font-extrabold text-charcoal sm:text-3xl">
                  {seller.name}
                </h1>
                <span className="rounded-full bg-forest-tint px-3 py-0.5 text-xs font-semibold text-forest">
                  Verified Seller
                </span>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-charcoal-muted">
                {seller.location && <span>{seller.location}</span>}
                <span>Member since {joinedYear}</span>
                {seller.ratingCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-charcoal">
                    <StarRow rating={seller.ratingAvg} />
                    <span>
                      {seller.ratingAvg} ({seller.ratingCount}{" "}
                      {seller.ratingCount === 1 ? "review" : "reviews"})
                    </span>
                  </span>
                ) : (
                  <span>New seller</span>
                )}
              </div>

              {seller.bio && (
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-charcoal-soft">
                  {seller.bio}
                </p>
              )}
            </div>
          </div>

          <div className="flex gap-3">
            <div className="rounded-2xl border border-stone-border bg-canvas px-4 py-3 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-charcoal-muted">
                For Sale
              </p>
              <p className="font-display text-xl font-extrabold text-charcoal">
                {stats.activeCount}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-border bg-canvas px-4 py-3 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-charcoal-muted">
                Sold
              </p>
              <p className="font-display text-xl font-extrabold text-forest">
                {stats.soldCount}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Seller Listings */}
      <section className="mt-10">
        <h2 className="mb-6 font-display text-2xl font-bold text-charcoal">
          Wardrobe Listings ({listings.length})
        </h2>

        {listings.length === 0 ? (
          <div className="rounded-3xl border border-stone-border bg-white p-10 text-center">
            <p className="text-sm text-charcoal-muted">
              This seller currently has no active pieces listed.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {listings.map((item) => (
              <ProductCard key={item._id} item={item} />
            ))}
          </div>
        )}
      </section>

      {/* Reviews & Ratings */}
      <section className="mt-14 border-t border-stone-border pt-10">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="font-display text-2xl font-bold text-charcoal">
              Seller Reviews ({reviews.length})
            </h2>
            <p className="mt-1 text-sm text-charcoal-muted">
              Community feedback on item accuracy, packaging, and communication.
            </p>

            {isAuthenticated && !isOwnProfile && (
              <form
                onSubmit={handleReviewSubmit}
                className="mt-6 rounded-3xl border border-stone-border bg-white p-6 shadow-editorial"
              >
                <h3 className="font-display text-base font-bold text-charcoal">
                  Leave a Review
                </h3>

                <div className="mt-4">
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
                    Rating
                  </label>
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRatingInput(star)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                          ratingInput >= star
                            ? "border-forest bg-forest text-white"
                            : "border-stone-border bg-canvas text-charcoal-muted"
                        }`}
                      >
                        {star} ★
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4">
                  <label
                    htmlFor="review-comment"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
                  >
                    Comment
                  </label>
                  <textarea
                    id="review-comment"
                    rows={3}
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder="How was the condition and delivery?"
                    className="input-editorial resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingReview}
                  className="btn-primary mt-4 w-full py-2.5 text-xs"
                >
                  {submittingReview ? "Submitting..." : "Publish Review"}
                </button>
              </form>
            )}
          </div>

          <div className="space-y-4 lg:col-span-7">
            {reviews.length === 0 ? (
              <div className="rounded-3xl border border-stone-border bg-white p-10 text-center">
                <p className="text-sm text-charcoal-muted">No reviews yet for this seller.</p>
              </div>
            ) : (
              reviews.map((rev) => (
                <div
                  key={rev._id}
                  className="rounded-2xl border border-stone-border bg-white p-5 shadow-editorial"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-forest-tint text-xs font-bold text-forest">
                        {rev.reviewer?.name?.charAt(0)?.toUpperCase() || "B"}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-charcoal">
                          {rev.reviewer?.name || "Buyer"}
                        </p>
                        <p className="text-[11px] text-charcoal-muted">
                          {new Date(rev.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <StarRow rating={rev.rating} />
                  </div>

                  {rev.comment && (
                    <p className="mt-3 text-sm leading-relaxed text-charcoal-soft">
                      {rev.comment}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export default SellerProfile;
