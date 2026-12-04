import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import gsap from "gsap";
import api, { getErrorMessage } from "../api/client";
import ProductCard from "../components/ProductCard";
import Hero3DStage from "../components/hero/Hero3DStage";
import { useAuth } from "../context/AuthContext";
import { FALLBACK_ITEM_IMAGE, getImageUrl, getRelatedFallbackImage } from "../utils/image";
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

const WOMEN_COLLECTION_IMAGE = "/images/collection-women.jpg";
const MEN_COLLECTION_IMAGE = "/images/collection-men.jpg";
const CAMPAIGN_BANNER_IMAGE = "/images/campaign-atelier.jpg";
const SUSTAINABILITY_IMAGE = "/images/sustainability-fibers.jpg";

function ProductSkeletonGrid({ count = 4 }) {
  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
      {[...Array(count)].map((_, idx) => (
        <div key={idx}>
          <div className="aspect-[3/4] animate-pulse border border-line bg-canvas-subtle" />
          <div className="mt-3.5 space-y-2">
            <div className="h-2.5 w-20 animate-pulse bg-canvas-muted" />
            <div className="h-4 w-3/4 animate-pulse bg-canvas-muted" />
            <div className="h-3 w-1/3 animate-pulse bg-canvas-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Home() {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [heroGender, setHeroGender] = useState("women");
  const [items, setItems] = useState([]);
  const [trendingItems, setTrendingItems] = useState([]);
  const [recommendedItems, setRecommendedItems] = useState([]);
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const heroCopyRef = useRef(null);

  const activeCategory = searchParams.get("category") || "All";
  const activeSearch = searchParams.get("search") || "";
  const currentUserId = user?._id || user?.id || null;

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (prefersReduced || !heroCopyRef.current) return;

    const ctx = gsap.context(() => {
      gsap.from(".hero-stagger", {
        y: 18,
        opacity: 0,
        duration: 0.75,
        stagger: 0.08,
        ease: "power2.out",
        clearProps: "transform",
      });
    }, heroCopyRef);

    return () => ctx.revert();
  }, []);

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
      getRecentlyViewed()
        .filter((entry) => !currentUserId || (entry.uploader?._id || entry.uploader) !== currentUserId)
        .slice(0, 4)
    );

    return () => {
      isMounted = false;
    };
  }, [authLoading, isAuthenticated, currentUserId, activeCategory, activeSearch]);

  const featuredSellers = useMemo(() => {
    const pool = [...trendingItems, ...items];
    const map = new Map();
    for (const item of pool) {
      const sellerObj = item?.uploader;
      const sellerId = sellerObj?._id || sellerObj;
      const sellerName = sellerObj?.name;
      if (!sellerId || !sellerName) continue;
      if (!map.has(sellerId)) {
        map.set(sellerId, {
          id: sellerId,
          name: sellerName,
          count: 1,
          sampleImage: (Array.isArray(item.images) && item.images[0]) || item.imageUrl,
          sampleTitle: item.title,
        });
      } else {
        map.get(sellerId).count += 1;
      }
      if (map.size >= 3) break;
    }
    return Array.from(map.values());
  }, [items, trendingItems]);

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
    <div className="bg-canvas text-charcoal">
      {/* 1. Editorial Hero with Studio Lookbook */}
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-7xl grid-cols-1 lg:h-[calc(100vh-5rem)] lg:min-h-[480px] lg:max-h-[620px] lg:grid-cols-12">
          {/* Left Copy Column */}
          <div
            ref={heroCopyRef}
            className="flex flex-col justify-between px-4 py-8 sm:px-6 lg:col-span-6 lg:px-10 lg:py-10"
          >
            <div>
              <p className="hero-stagger eyebrow-editorial">
                Autumn / Winter Archive · Considered Tailoring
              </p>

              <h1 className="hero-stagger mt-4 font-serif text-4xl font-normal leading-[1.03] tracking-tight text-charcoal sm:text-5xl lg:text-[58px]">
                Wear it again.
                <br />
                <span className="italic text-forest">Love it longer.</span>
              </h1>

              <p className="hero-stagger mt-4 max-w-md text-sm leading-relaxed text-charcoal-soft sm:text-base">
                Discover considered fashion. Give exceptional pieces another life.
              </p>

              <div className="hero-stagger mt-6 flex flex-wrap items-center gap-3.5">
                <Link to="/shop" className="btn-primary">
                  Discover the Collection
                </Link>
                <Link to="/add-item" className="btn-secondary">
                  Sell Your Style
                </Link>
              </div>
            </div>

            {/* Interactive Women / Men Look Switcher */}
            <div className="hero-stagger mt-8 border-t border-line pt-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-olive">
                    Atelier Study
                  </p>
                  <p className="mt-0.5 font-serif text-base text-charcoal sm:text-lg">
                    {heroGender === "women"
                      ? "01 — Ivory Cashmere Trench & Draped Wool"
                      : "02 — Forest Wool Overcoat & Tailored Trouser"}
                  </p>
                </div>

                <div className="inline-flex border border-line bg-white" role="tablist" aria-label="Lookbook silhouettes">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={heroGender === "women"}
                    onClick={() => setHeroGender("women")}
                    className={`px-4 py-2 text-[11px] font-medium uppercase tracking-[0.16em] transition-colors ${
                      heroGender === "women"
                        ? "bg-forest text-canvas"
                        : "text-charcoal-soft hover:text-charcoal"
                    }`}
                  >
                    Women
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={heroGender === "men"}
                    onClick={() => setHeroGender("men")}
                    className={`border-l border-line px-4 py-2 text-[11px] font-medium uppercase tracking-[0.16em] transition-colors ${
                      heroGender === "men"
                        ? "bg-forest text-canvas"
                        : "text-charcoal-soft hover:text-charcoal"
                    }`}
                  >
                    Men
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Studio Lookbook */}
          <div className="relative h-[380px] overflow-hidden border-t border-line bg-canvas-subtle sm:h-[440px] lg:col-span-6 lg:h-full lg:border-l lg:border-t-0">
            <Hero3DStage activeGender={heroGender} />
            <div className="pointer-events-none absolute bottom-4 left-5 right-5 flex items-center justify-between text-[10px] font-medium uppercase tracking-[0.2em] text-charcoal-soft">
              <span>{heroGender === "women" ? "Silhouette Study W·01" : "Silhouette Study M·02"}</span>
              <span>Quiet Studio Edition</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Curated Men's & Women's Collections */}
      <section className="border-b border-line">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
          <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="eyebrow-editorial">Curated Edits</p>
              <h2 className="mt-2 font-serif text-3xl text-charcoal sm:text-4xl">
                Women&apos;s &amp; Men&apos;s Wardrobes
              </h2>
            </div>
            <Link
              to="/shop"
              className="text-[11px] font-medium uppercase tracking-[0.18em] text-charcoal underline-offset-4 hover:underline"
            >
              View All Archive →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            <Link to="/shop?gender=Women" className="group block">
              <div className="relative aspect-[4/4] max-h-[500px] overflow-hidden border border-line bg-canvas-subtle">
                <img
                  src={WOMEN_COLLECTION_IMAGE}
                  alt="Women's tailored linen and wool editorial collection"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = "/images/hero-women.jpg";
                  }}
                  className="h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-charcoal/55 via-charcoal/15 to-transparent p-8 text-canvas">
                  <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-canvas/85">
                    01 / Women
                  </p>
                  <h3 className="mt-1 font-serif text-3xl text-white">
                    Sculptural Tailoring &amp; Knitwear
                  </h3>
                  <span className="mt-3 inline-block border-b border-white/60 pb-0.5 text-[11px] uppercase tracking-[0.16em]">
                    Explore Women&apos;s Edit
                  </span>
                </div>
              </div>
            </Link>

            <Link to="/shop?gender=Men" className="group block">
              <div className="relative aspect-[4/4] max-h-[500px] overflow-hidden border border-line bg-canvas-subtle">
                <img
                  src={MEN_COLLECTION_IMAGE}
                  alt="Men's minimalist outerwear and suiting editorial collection"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = "/images/hero-men.jpg";
                  }}
                  className="h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-charcoal/55 via-charcoal/15 to-transparent p-8 text-canvas">
                  <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-canvas/85">
                    02 / Men
                  </p>
                  <h3 className="mt-1 font-serif text-3xl text-white">
                    Architectural Outerwear &amp; Staples
                  </h3>
                  <span className="mt-3 inline-block border-b border-white/60 pb-0.5 text-[11px] uppercase tracking-[0.16em]">
                    Explore Men&apos;s Edit
                  </span>
                </div>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* 3. New Arrivals (Live Marketplace API Data) */}
      <section id="new-arrivals" className="border-b border-line">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
          <div className="mb-8 flex flex-col justify-between gap-6 border-b border-line pb-6 lg:flex-row lg:items-end">
            <div>
              <p className="eyebrow-editorial">
                {activeSearch
                  ? `Search Results · "${activeSearch}"`
                  : activeCategory !== "All"
                  ? `${activeCategory} Archive`
                  : "Freshly Curated"}
              </p>
              <h2 className="mt-2 font-serif text-3xl text-charcoal sm:text-4xl">
                {activeSearch || activeCategory !== "All" ? "Selected Pieces" : "New Arrivals"}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {!loading && !error && (
                <span className="text-xs text-charcoal-muted">
                  {items.length} of {totalCount} {totalCount === 1 ? "piece" : "pieces"}
                </span>
              )}
              {(activeCategory !== "All" || activeSearch) && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-[11px] font-medium uppercase tracking-[0.16em] text-forest underline underline-offset-4"
                >
                  Reset
                </button>
              )}
              <Link
                to="/shop"
                className="text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal hover:text-forest"
              >
                Shop Full Catalog →
              </Link>
            </div>
          </div>

          {/* Understated Category Filter Bar */}
          <div className="mb-10 flex items-center gap-5 overflow-x-auto pb-2">
            {CATEGORIES.map((category) => {
              const isSelected = activeCategory.toLowerCase() === category.toLowerCase();
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => handleCategoryChange(category)}
                  className={`whitespace-nowrap border-b pb-1.5 text-[11px] font-medium uppercase tracking-[0.18em] transition-colors ${
                    isSelected
                      ? "border-charcoal text-charcoal"
                      : "border-transparent text-charcoal-muted hover:text-charcoal"
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>

          {loading && <ProductSkeletonGrid count={4} />}

          {!loading && error && (
            <div className="border border-terracotta/30 bg-terracotta-tint p-8 text-center">
              <p className="font-serif text-xl text-charcoal">{error}</p>
              <p className="mt-1 text-xs text-charcoal-soft">
                Please verify the marketplace API is reachable and refresh the page.
              </p>
            </div>
          )}

          {!loading && !error && items.length === 0 && (
            <div className="border border-line bg-white p-14 text-center">
              <h3 className="font-serif text-2xl text-charcoal">
                No pieces match your current selection
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-charcoal-muted">
                Clear the active filter or be the first member to contribute a piece to this edit.
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-4">
                {(activeCategory !== "All" || activeSearch) && (
                  <button type="button" onClick={clearFilters} className="btn-secondary">
                    Reset Selection
                  </button>
                )}
                <Link to="/add-item" className="btn-primary">
                  Sell Your Style
                </Link>
              </div>
            </div>
          )}

          {!loading && !error && items.length > 0 && (
            <>
              <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
                {items.map((item) => (
                  <ProductCard key={item._id} item={item} />
                ))}
              </div>

              {totalCount > items.length && (
                <div className="mt-12 text-center">
                  <Link
                    to={
                      activeCategory !== "All"
                        ? `/shop?category=${encodeURIComponent(activeCategory)}`
                        : "/shop"
                    }
                    className="btn-secondary"
                  >
                    Discover All {totalCount} Pieces
                  </Link>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* 4. Large Editorial Campaign Section */}
      <section className="border-b border-line bg-canvas-subtle">
        <div className="mx-auto grid max-w-7xl grid-cols-1 lg:grid-cols-12">
          <div className="aspect-[16/10] max-h-[460px] overflow-hidden border-b border-line lg:col-span-7 lg:aspect-auto lg:h-[460px] lg:border-b-0 lg:border-r">
            <img
              src={CAMPAIGN_BANNER_IMAGE}
              alt="Curated wool coats and natural fabrics on studio rack"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = FALLBACK_ITEM_IMAGE;
              }}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="flex flex-col justify-center px-6 py-14 sm:px-10 lg:col-span-5 lg:px-14">
            <p className="eyebrow-editorial">The Circular Monograph</p>
            <h2 className="mt-4 font-serif text-4xl leading-tight text-charcoal">
              Crafted once,
              <br />
              <span className="italic">treasured through decades.</span>
            </h2>
            <p className="mt-5 text-sm leading-relaxed text-charcoal-soft">
              Every listing undergoes moderator review for fabric integrity, stitching quality,
              and honest condition grading—ensuring each archival garment meets gallery standards
              before reaching your wardrobe.
            </p>
            <div className="mt-8">
              <Link to="/shop?category=Outerwear" className="btn-secondary">
                Shop Outerwear Archive
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Featured Pre-Loved Pieces & Personalized Picks */}
      {!loading && !error && activeCategory === "All" && !activeSearch && trendingItems.length > 0 && (
        <section className="border-b border-line">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
            <div className="mb-10 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <p className="eyebrow-editorial">Most Coveted</p>
                <h2 className="mt-2 font-serif text-3xl text-charcoal sm:text-4xl">
                  Featured Pre-Loved Pieces
                </h2>
              </div>
              <Link
                to="/shop?sort=popular"
                className="text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal hover:text-forest"
              >
                Explore Most Saved →
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {trendingItems.map((item) => (
                <ProductCard key={`trending-${item._id}`} item={item} />
              ))}
            </div>

            {recommendedItems.length > 0 && (
              <div className="mt-16 border-t border-line pt-12">
                <div className="mb-8 flex items-end justify-between">
                  <div>
                    <p className="eyebrow-editorial">Curated For You</p>
                    <h3 className="mt-1.5 font-serif text-2xl text-charcoal">
                      Selected From Your Tastes
                    </h3>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
                  {recommendedItems.map((item) => (
                    <ProductCard key={`rec-${item._id}`} item={item} />
                  ))}
                </div>
              </div>
            )}

            {recentlyViewed.length > 0 && (
              <div className="mt-16 border-t border-line pt-12">
                <p className="eyebrow-editorial">Recently Viewed</p>
                <div className="mt-6 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
                  {recentlyViewed.map((item) => (
                    <ProductCard key={`recent-${item._id}`} item={item} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 6. Sustainability & Circular Fashion Story */}
      <section className="border-b border-line bg-forest text-canvas">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-forest-sage">
                Sustainability &amp; Circularity
              </p>
              <h2 className="mt-4 font-serif text-4xl leading-tight text-white sm:text-5xl">
                Measured restraint in every rotation.
              </h2>
              <p className="mt-5 text-sm leading-relaxed text-forest-sage">
                Extending the life of fine wool, linen, and cotton outerwear keeps existing
                resources in circulation while rewarding thoughtful wardrobe curation.
              </p>
            </div>

            <div className="lg:col-span-7">
              <div className="mb-8 aspect-[16/9] overflow-hidden border border-white/15 bg-forest-dark">
                <img
                  src={SUSTAINABILITY_IMAGE}
                  alt="Raw Belgian linen, cashmere, and herringbone wool textiles on stone"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = FALLBACK_ITEM_IMAGE;
                  }}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="grid grid-cols-1 gap-8 sm:grid-cols-3">
                <div className="border-l border-white/20 pl-5">
                  <p className="font-serif text-4xl text-white">8.2 kg</p>
                  <p className="mt-2 text-xs leading-relaxed text-forest-sage">
                    Estimated CO₂e displaced per pre-loved garment kept in active rotation.
                  </p>
                </div>
                <div className="border-l border-white/20 pl-5">
                  <p className="font-serif text-4xl text-white">2,700 L</p>
                  <p className="mt-2 text-xs leading-relaxed text-forest-sage">
                    Water footprint conserved compared to virgin textile production.
                  </p>
                </div>
                <div className="border-l border-white/20 pl-5">
                  <p className="font-serif text-4xl text-white">100%</p>
                  <p className="mt-2 text-xs leading-relaxed text-forest-sage">
                    Curator-reviewed listings with verified provenance and wallet protection.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Featured Sellers (Live Storefronts) */}
      <section className="border-b border-line">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
          <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="eyebrow-editorial">Independent Wardrobes</p>
              <h2 className="mt-2 font-serif text-3xl text-charcoal sm:text-4xl">
                Featured Community Closets
              </h2>
            </div>
            <Link
              to="/add-item"
              className="text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal hover:text-forest"
            >
              Open Your Closet →
            </Link>
          </div>

          {featuredSellers.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {featuredSellers.map((seller, index) => (
                <Link
                  key={seller.id}
                  to={`/seller/${seller.id}`}
                  className="group flex flex-col border border-line bg-white p-6 transition-colors hover:border-charcoal"
                >
                  <div className="flex items-center justify-between text-[10px] font-medium uppercase tracking-[0.2em] text-olive">
                    <span>Closet 0{index + 1}</span>
                    <span>{seller.count} Curated</span>
                  </div>
                  <div className="mt-4 aspect-[4/3] overflow-hidden border border-line/70 bg-canvas-subtle">
                    <img
                      src={getImageUrl(seller.sampleImage, { title: seller.sampleTitle })}
                      alt={seller.sampleTitle}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getRelatedFallbackImage({
                          title: seller.sampleTitle,
                        });
                      }}
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                    />
                  </div>
                  <h3 className="mt-5 font-serif text-2xl text-charcoal group-hover:text-forest">
                    {seller.name}
                  </h3>
                  <p className="mt-1 truncate text-xs text-charcoal-muted">
                    Featuring {seller.sampleTitle}
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {[
                {
                  index: "Closet 01",
                  title: "Archival Outerwear",
                  copy: "Structured wool coats, gabardine trenches, and cold-weather tailoring.",
                  image: "/images/fallback-outerwear.jpg",
                  to: "/shop?category=Outerwear",
                },
                {
                  index: "Closet 02",
                  title: "Natural Fiber Staples",
                  copy: "Unbleached linen shirting, raw denim, and everyday minimalist knitwear.",
                  image: "/images/sustainability-fibers.jpg",
                  to: "/shop?category=Tops",
                },
                {
                  index: "Closet 03",
                  title: "Peer Garment Exchanges",
                  copy: "Propose 1-to-1 circular wardrobe swaps directly with verified members.",
                  image: "/images/fallback-accessories.jpg",
                  to: "/exchanges",
                },
              ].map((card) => (
                <Link
                  key={card.index}
                  to={card.to}
                  className="group flex flex-col border border-line bg-white p-6 transition-colors hover:border-charcoal"
                >
                  <p className="eyebrow-editorial">{card.index}</p>
                  <div className="mt-4 aspect-[4/3] overflow-hidden border border-line/70 bg-canvas-subtle">
                    <img
                      src={card.image}
                      alt={card.title}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = FALLBACK_ITEM_IMAGE;
                      }}
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                    />
                  </div>
                  <h3 className="mt-5 font-serif text-2xl text-charcoal group-hover:text-forest">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-sm text-charcoal-soft">{card.copy}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 8. Editorial How-It-Works & Newsletter Bridge */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-10 lg:py-24">
        <div className="grid grid-cols-1 gap-10 border border-line bg-white p-8 sm:p-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5">
            <p className="eyebrow-editorial">The Exchange Protocol</p>
            <h2 className="mt-3 font-serif text-3xl text-charcoal sm:text-4xl">
              Pass pieces along effortlessly.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-charcoal-soft">
              Earn wallet credit or propose direct swaps with community members. Every step is
              protected from listing review through doorstep fulfillment.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3 lg:col-span-7">
            {[
              {
                step: "I.",
                title: "Document",
                desc: "Photograph your garment in natural light with clear measurements.",
              },
              {
                step: "II.",
                title: "Verify",
                desc: "Curators review fabric quality and authenticity prior to publishing.",
              },
              {
                step: "III.",
                title: "Circulate",
                desc: "Receive wallet credit or swap for your next enduring piece.",
              },
            ].map((item) => (
              <div key={item.step} className="border-t border-line pt-4">
                <span className="font-serif text-xl italic text-olive">{item.step}</span>
                <h3 className="mt-2 font-serif text-xl text-charcoal">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-charcoal-soft">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

export default Home;
