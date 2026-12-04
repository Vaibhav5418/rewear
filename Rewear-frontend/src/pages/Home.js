import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import ProductCard from "../components/ProductCard";
import { useAuth } from "../context/AuthContext";
import { FALLBACK_ITEM_IMAGE } from "../utils/image";
import { getRecentlyViewed } from "../utils/recentlyViewed";

const CATEGORIES = [
  "All",
  "Women",
  "Men",
  "Outerwear",
  "Tops",
  "Bottoms",
  "Dresses",
  "Footwear",
  "Accessories",
];

const HERO_IMAGE =
  "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1200&q=80";

function ProductSkeletonGrid({ count = 8 }) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {[...Array(count)].map((_, idx) => (
        <div
          key={idx}
          className="overflow-hidden rounded-2xl border border-stone-border bg-white"
        >
          <div className="aspect-[4/5] animate-pulse bg-canvas-muted" />
          <div className="space-y-3 p-4">
            <div className="h-3 w-20 animate-pulse rounded bg-canvas-muted" />
            <div className="h-4 w-3/4 animate-pulse rounded bg-canvas-muted" />
            <div className="h-6 w-1/2 animate-pulse rounded bg-canvas-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Home() {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const [items, setItems] = useState([]);
  const [trendingItems, setTrendingItems] = useState([]);
  const [recommendedItems, setRecommendedItems] = useState([]);
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();

  const activeCategory = searchParams.get("category") || "All";
  const activeSearch = searchParams.get("search") || "";
  const currentUserId = user?._id || user?.id || null;

  useEffect(() => {
    if (authLoading) return;

    let isMounted = true;
    setLoading(true);
    setError("");

    const catalogParams = {
      paginated: "true",
      page: 1,
      limit: 8,
      sort: "newest",
    };
    if (activeCategory !== "All") catalogParams.category = activeCategory;
    if (activeSearch) catalogParams.search = activeSearch;

    const requests = [api.get("/items", { params: catalogParams })];
    if (activeCategory === "All" && !activeSearch) {
      requests.push(api.get("/items/trending", { params: { limit: 4 } }));
      if (isAuthenticated) {
        requests.push(api.get("/items/recommendations", { params: { limit: 4 } }));
      }
    }

    Promise.all(requests)
      .then(([catalogRes, trendingRes, recRes]) => {
        if (!isMounted) return;
        const catalogData = catalogRes.data;
        const list = Array.isArray(catalogData) ? catalogData : catalogData?.items || [];
        setItems(list);
        setTotalCount(catalogData?.pagination?.total ?? list.length);

        if (trendingRes) {
          setTrendingItems(Array.isArray(trendingRes.data) ? trendingRes.data : []);
        }
        if (recRes) {
          setRecommendedItems(Array.isArray(recRes.data) ? recRes.data : []);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(getErrorMessage(err, "Unable to load curated items right now."));
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    setRecentlyViewed(
      getRecentlyViewed().filter(
        (entry) => !currentUserId || (entry.uploader?._id || entry.uploader) !== currentUserId
      ).slice(0, 4)
    );

    return () => {
      isMounted = false;
    };
  }, [authLoading, isAuthenticated, currentUserId, activeCategory, activeSearch]);

  const handleCategoryChange = (category) => {
    const next = new URLSearchParams(searchParams);
    if (category === "All") {
      next.delete("category");
    } else {
      next.set("category", category);
    }
    setSearchParams(next);
  };

  const clearFilters = () => {
    setSearchParams({});
  };

  return (
    <div>
      {/* Editorial Hero */}
      <section className="border-b border-stone-border bg-canvas">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-16">
          <div className="lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-forest/20 bg-forest-tint px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-forest">
              Curated Circular Wardrobe
            </span>

            <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-charcoal sm:text-5xl lg:text-6xl">
              Second-hand style,{" "}
              <span className="text-forest">thoughtfully curated.</span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-charcoal-soft sm:text-lg">
              Discover quality pre-loved garments reviewed by our community curators.
              Shop curated pieces with ReWear wallet credit or pass along pieces ready for a second life.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to="/shop" className="btn-primary">
                Explore Full Catalog
              </Link>
              <Link to="/add-item" className="btn-secondary">
                List a Piece
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-4 border-t border-stone-border pt-6">
              <div>
                <p className="font-display text-xl font-bold text-charcoal sm:text-2xl">
                  100%
                </p>
                <p className="mt-0.5 text-xs text-charcoal-muted">
                  Moderator-reviewed listings
                </p>
              </div>
              <div>
                <p className="font-display text-xl font-bold text-charcoal sm:text-2xl">
                  Rs. 500
                </p>
                <p className="mt-0.5 text-xs text-charcoal-muted">
                  Welcome wallet credit
                </p>
              </div>
              <div>
                <p className="font-display text-xl font-bold text-forest sm:text-2xl">
                  ~8 kg
                </p>
                <p className="mt-0.5 text-xs text-charcoal-muted">
                  CO₂e saved per garment
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative mx-auto max-w-lg lg:max-w-none">
              <div className="aspect-[4/4.4] overflow-hidden rounded-3xl border border-stone-border bg-canvas-subtle shadow-editorial-hover">
                <img
                  src={HERO_IMAGE}
                  alt="Curated sustainable wardrobe collection on hangers"
                  onError={(e) => {
                    e.currentTarget.src = FALLBACK_ITEM_IMAGE;
                  }}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="absolute -bottom-4 left-4 right-4 rounded-2xl border border-stone-border bg-canvas/95 p-4 shadow-editorial backdrop-blur-md sm:left-6 sm:right-auto sm:max-w-xs">
                <p className="text-xs font-semibold uppercase tracking-wider text-forest">
                  Spring Circular Edit
                </p>
                <p className="mt-1 text-sm font-medium text-charcoal">
                  Hand-picked outerwear, organic denim, and everyday staples ready to rewear.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Category Navigation Strip */}
      <section className="border-b border-stone-border bg-canvas-subtle/60">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4 overflow-x-auto pb-1">
            <div className="flex items-center gap-2">
              {CATEGORIES.map((category) => {
                const isSelected =
                  activeCategory.toLowerCase() === category.toLowerCase();
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => handleCategoryChange(category)}
                    className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-all duration-200 ${
                      isSelected
                        ? "bg-forest text-white shadow-sm"
                        : "border border-stone-border bg-white text-charcoal-soft hover:border-forest hover:text-forest"
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-4">
              {(activeCategory !== "All" || activeSearch) && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="whitespace-nowrap text-xs font-semibold text-forest underline-offset-4 hover:underline"
                >
                  Reset
                </button>
              )}
              <Link
                to="/shop"
                className="whitespace-nowrap text-xs font-semibold text-charcoal hover:text-forest"
              >
                Advanced Filters →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Trending Pieces */}
      {!loading && !error && activeCategory === "All" && !activeSearch && trendingItems.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-end justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-forest">
                Most Coveted
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-charcoal sm:text-3xl">
                Trending Pieces
              </h2>
            </div>
            <Link
              to="/shop?sort=popular"
              className="text-sm font-semibold text-forest hover:underline"
            >
              View popular →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {trendingItems.map((item) => (
              <ProductCard key={`trending-${item._id}`} item={item} />
            ))}
          </div>
        </section>
      )}

      {/* Personalized Recommendations */}
      {!loading && !error && activeCategory === "All" && !activeSearch && recommendedItems.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-end justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-forest">
                Tailored Picks
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-charcoal sm:text-3xl">
                Recommended For You
              </h2>
            </div>
            <Link to="/shop" className="text-sm font-semibold text-forest hover:underline">
              Explore all →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {recommendedItems.map((item) => (
              <ProductCard key={`rec-${item._id}`} item={item} />
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed */}
      {activeCategory === "All" && !activeSearch && recentlyViewed.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-end justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                Continue Browsing
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-charcoal">
                Recently Viewed
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {recentlyViewed.map((item) => (
              <ProductCard key={`recent-${item._id}`} item={item} />
            ))}
          </div>
        </section>
      )}

      {/* New Arrivals / Filtered Catalog */}
      <section id="new-arrivals" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-forest">
              {activeSearch
                ? `Search results for "${activeSearch}"`
                : activeCategory !== "All"
                ? `${activeCategory} Edit`
                : "Freshly Approved"}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-charcoal sm:text-3xl">
              {activeSearch || activeCategory !== "All"
                ? "Curated Matches"
                : "New Arrivals"}
            </h2>
          </div>

          <div className="flex items-center gap-4">
            {!loading && !error && (
              <p className="text-sm text-charcoal-muted">
                Showing {items.length} of {totalCount} {totalCount === 1 ? "piece" : "pieces"}
              </p>
            )}
            <Link to="/shop" className="text-sm font-semibold text-forest hover:underline">
              Shop all →
            </Link>
          </div>
        </div>

        {loading && <ProductSkeletonGrid />}

        {!loading && error && (
          <div className="rounded-2xl border border-terracotta/25 bg-terracotta-tint p-8 text-center">
            <p className="font-display text-lg font-bold text-charcoal">{error}</p>
            <p className="mt-1 text-sm text-charcoal-soft">
              Please verify the backend server is running and refresh the page.
            </p>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="rounded-3xl border border-stone-border bg-white p-12 text-center shadow-editorial">
            <h3 className="font-display text-xl font-bold text-charcoal">
              No pieces match your current view
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-charcoal-muted">
              Try clearing your search or category filter, or be the first member to list a piece in this category.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {(activeCategory !== "All" || activeSearch) && (
                <button type="button" onClick={clearFilters} className="btn-secondary">
                  View All Pieces
                </button>
              )}
              <Link to="/add-item" className="btn-primary">
                List a Piece
              </Link>
            </div>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {items.map((item) => (
                <ProductCard key={item._id} item={item} />
              ))}
            </div>

            {totalCount > items.length && (
              <div className="mt-10 text-center">
                <Link
                  to={
                    activeCategory !== "All"
                      ? `/shop?category=${encodeURIComponent(activeCategory)}`
                      : "/shop"
                  }
                  className="btn-secondary"
                >
                  Browse all {totalCount} pieces →
                </Link>
              </div>
            )}
          </>
        )}
      </section>

      {/* Circular How-It-Works Editorial Band */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-3xl bg-forest px-6 py-12 text-canvas sm:px-12 lg:py-14">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-forest-sage">
                How ReWear Works
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold leading-tight text-white">
                Give your closet a second chapter.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-forest-sage">
                Every approved garment keeps quality textiles in circulation and rewards your
                next thoughtful wardrobe find.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-7">
              {[
                {
                  step: "01",
                  title: "List in minutes",
                  desc: "Upload clear photos, size, condition, and price in Rs.",
                },
                {
                  step: "02",
                  title: "Curated review",
                  desc: "Moderators verify quality before pieces go live.",
                },
                {
                  step: "03",
                  title: "Buy & earn",
                  desc: "Earn Rs. wallet credit when your items find a new wardrobe.",
                },
              ].map((card) => (
                <div
                  key={card.step}
                  className="rounded-2xl border border-white/15 bg-white/5 p-5"
                >
                  <span className="font-display text-xs font-bold tracking-wider text-forest-sage">
                    {card.step}
                  </span>
                  <h3 className="mt-2 font-display text-base font-bold text-white">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-forest-sage">
                    {card.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default Home;
