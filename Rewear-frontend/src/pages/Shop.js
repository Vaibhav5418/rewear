import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import ProductCard from "../components/ProductCard";
import { useAuth } from "../context/AuthContext";

const DEFAULT_CATEGORIES = [
  "Women",
  "Men",
  "Outerwear",
  "Tops",
  "Bottoms",
  "Dresses",
  "Footwear",
  "Accessories",
];

const DEFAULT_CONDITIONS = ["New with Tags", "Like New", "Good", "Fair"];

const SORT_OPTIONS = [
  { value: "newest", label: "Newest First" },
  { value: "popular", label: "Most Popular" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
];

function Shop() {
  const { user, loading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 1,
  });
  const [filterMeta, setFilterMeta] = useState({
    categories: DEFAULT_CATEGORIES,
    sizes: [],
    conditions: DEFAULT_CONDITIONS,
    priceRange: { min: 0, max: 5000 },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const search = searchParams.get("search") || "";
  const category = searchParams.get("category") || "";
  const size = searchParams.get("size") || "";
  const condition = searchParams.get("condition") || "";
  const minPrice = searchParams.get("minPrice") || "";
  const maxPrice = searchParams.get("maxPrice") || "";
  const sort = searchParams.get("sort") || "newest";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));

  const [searchDraft, setSearchDraft] = useState(search);
  const [minDraft, setMinDraft] = useState(minPrice);
  const [maxDraft, setMaxDraft] = useState(maxPrice);

  useEffect(() => {
    setSearchDraft(search);
    setMinDraft(minPrice);
    setMaxDraft(maxPrice);
  }, [search, minPrice, maxPrice]);

  useEffect(() => {
    api
      .get("/items/filters")
      .then((res) => {
        const data = res.data || {};
        setFilterMeta({
          categories:
            data.categories?.length > 0 ? data.categories : DEFAULT_CATEGORIES,
          sizes: data.sizes || [],
          conditions:
            data.conditions?.length > 0 ? data.conditions : DEFAULT_CONDITIONS,
          priceRange: data.priceRange || { min: 0, max: 5000 },
        });
      })
      .catch(() => {});
  }, []);

  const currentUserId = user?._id || user?.id || null;

  useEffect(() => {
    if (authLoading) return;
    let isMounted = true;
    setLoading(true);
    setError("");

    const params = {
      paginated: "true",
      page,
      limit: 12,
      sort,
    };
    if (search) params.search = search;
    if (category) params.category = category;
    if (size) params.size = size;
    if (condition) params.condition = condition;
    if (minPrice) params.minPrice = minPrice;
    if (maxPrice) params.maxPrice = maxPrice;

    api
      .get("/items", { params })
      .then((res) => {
        if (!isMounted) return;
        const list = res.data?.items || [];
        setItems(list);
        setPagination(
          res.data?.pagination || {
            page: 1,
            limit: 12,
            total: list.length,
            totalPages: 1,
          }
        );
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(getErrorMessage(err, "Unable to load catalog right now."));
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [authLoading, currentUserId, search, category, size, condition, minPrice, maxPrice, sort, page]);

  const updateFilter = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value) {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    if (key !== "page") {
      next.delete("page");
    }
    setSearchParams(next);
  };

  const applyPriceFilter = (e) => {
    e.preventDefault();
    const next = new URLSearchParams(searchParams);
    if (minDraft.trim()) next.set("minPrice", minDraft.trim());
    else next.delete("minPrice");
    if (maxDraft.trim()) next.set("maxPrice", maxDraft.trim());
    else next.delete("maxPrice");
    next.delete("page");
    setSearchParams(next);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    updateFilter("search", searchDraft.trim());
  };

  const clearAllFilters = () => {
    setSearchParams({});
  };

  const activeChips = useMemo(() => {
    const chips = [];
    if (search) chips.push({ key: "search", label: `Search: "${search}"` });
    if (category) chips.push({ key: "category", label: `Category: ${category}` });
    if (size) chips.push({ key: "size", label: `Size: ${size}` });
    if (condition) chips.push({ key: "condition", label: `Condition: ${condition}` });
    if (minPrice) chips.push({ key: "minPrice", label: `Min Rs. ${minPrice}` });
    if (maxPrice) chips.push({ key: "maxPrice", label: `Max Rs. ${maxPrice}` });
    return chips;
  }, [search, category, size, condition, minPrice, maxPrice]);

  const renderFilterControls = () => (
    <div className="space-y-6">
      {/* Category */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
          Category
        </h3>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => updateFilter("category", "")}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
              !category
                ? "bg-forest text-white"
                : "border border-stone-border bg-white text-charcoal-soft hover:border-forest"
            }`}
          >
            All
          </button>
          {filterMeta.categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() =>
                updateFilter("category", category.toLowerCase() === cat.toLowerCase() ? "" : cat)
              }
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                category.toLowerCase() === cat.toLowerCase()
                  ? "bg-forest text-white"
                  : "border border-stone-border bg-white text-charcoal-soft hover:border-forest"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Condition */}
      <div className="border-t border-stone-border pt-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
          Condition
        </h3>
        <div className="mt-3 space-y-2">
          {filterMeta.conditions.map((cond) => {
            const active = condition.toLowerCase() === cond.toLowerCase();
            return (
              <label key={cond} className="flex cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="radio"
                  name="condition"
                  checked={active}
                  onChange={() => updateFilter("condition", cond)}
                  className="h-4 w-4 accent-forest"
                />
                <span className={active ? "font-semibold text-forest" : "text-charcoal-soft"}>
                  {cond}
                </span>
              </label>
            );
          })}
          {condition && (
            <button
              type="button"
              onClick={() => updateFilter("condition", "")}
              className="text-xs font-semibold text-forest hover:underline"
            >
              Any condition
            </button>
          )}
        </div>
      </div>

      {/* Size */}
      {filterMeta.sizes.length > 0 && (
        <div className="border-t border-stone-border pt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            Size
          </h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {filterMeta.sizes.map((sz) => {
              const active = size.toLowerCase() === sz.toLowerCase();
              return (
                <button
                  key={sz}
                  type="button"
                  onClick={() => updateFilter("size", active ? "" : sz)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-forest text-white"
                      : "border border-stone-border bg-white text-charcoal-soft hover:border-forest"
                  }`}
                >
                  {sz}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Price Range */}
      <form onSubmit={applyPriceFilter} className="border-t border-stone-border pt-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
          Price Range (Rs.)
        </h3>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            value={minDraft}
            onChange={(e) => setMinDraft(e.target.value)}
            placeholder={`Min (${filterMeta.priceRange.min || 0})`}
            className="input-editorial py-2 text-xs"
          />
          <input
            type="number"
            min="0"
            value={maxDraft}
            onChange={(e) => setMaxDraft(e.target.value)}
            placeholder={`Max (${filterMeta.priceRange.max || 5000})`}
            className="input-editorial py-2 text-xs"
          />
        </div>
        <button type="submit" className="btn-secondary mt-3 w-full py-2 text-xs">
          Apply Price
        </button>
      </form>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header & Top Toolbar */}
      <div className="flex flex-col justify-between gap-4 border-b border-stone-border pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-forest">
            Curated Catalog
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-charcoal">
            Shop Pre-Loved Fashion
          </h1>
          <p className="mt-1 text-sm text-charcoal-muted">
            {loading
              ? "Searching wardrobe..."
              : `${pagination.total} verified ${pagination.total === 1 ? "piece" : "pieces"} available`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <form onSubmit={handleSearchSubmit} className="flex w-full sm:w-auto">
            <input
              type="search"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Search title, tag, brand..."
              className="input-editorial rounded-r-none py-2.5 sm:w-64"
            />
            <button
              type="submit"
              className="rounded-r-xl bg-forest px-4 text-xs font-semibold text-white transition-colors hover:bg-forest-hover"
            >
              Search
            </button>
          </form>

          <select
            value={sort}
            onChange={(e) => updateFilter("sort", e.target.value)}
            aria-label="Sort items"
            className="input-editorial w-auto py-2.5 text-xs font-semibold"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            className="btn-secondary px-4 py-2.5 text-xs lg:hidden"
          >
            Filters {activeChips.length > 0 ? `(${activeChips.length})` : ""}
          </button>
        </div>
      </div>

      {/* Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => updateFilter(chip.key, "")}
              className="inline-flex items-center gap-1.5 rounded-full bg-forest-tint px-3 py-1 text-xs font-semibold text-forest transition-colors hover:bg-forest-sage"
            >
              <span>{chip.label}</span>
              <span>×</span>
            </button>
          ))}
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-xs font-semibold text-charcoal-muted underline-offset-4 hover:text-charcoal hover:underline"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Main Content Grid */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:col-span-3 lg:block">
          <div className="sticky top-28 rounded-3xl border border-stone-border bg-white p-6 shadow-editorial">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-charcoal">Filters</h2>
              {activeChips.length > 0 && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-xs font-semibold text-forest hover:underline"
                >
                  Reset
                </button>
              )}
            </div>
            {renderFilterControls()}
          </div>
        </aside>

        {/* Mobile Filter Drawer */}
        {mobileFiltersOpen && (
          <div className="rounded-3xl border border-stone-border bg-white p-6 shadow-editorial lg:hidden">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-charcoal">Filters</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="text-xs font-semibold text-charcoal-muted"
              >
                Close ✕
              </button>
            </div>
            {renderFilterControls()}
          </div>
        )}

        {/* Results */}
        <div className="lg:col-span-9">
          {loading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {[...Array(6)].map((_, idx) => (
                <div
                  key={idx}
                  className="overflow-hidden rounded-2xl border border-stone-border bg-white"
                >
                  <div className="aspect-[4/5] animate-pulse bg-canvas-muted" />
                  <div className="space-y-3 p-4">
                    <div className="h-3 w-20 animate-pulse rounded bg-canvas-muted" />
                    <div className="h-4 w-3/4 animate-pulse rounded bg-canvas-muted" />
                    <div className="h-5 w-1/3 animate-pulse rounded bg-canvas-muted" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded-3xl border border-terracotta/25 bg-terracotta-tint p-8 text-center">
              <p className="font-display text-lg font-bold text-charcoal">{error}</p>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-3xl border border-stone-border bg-white p-12 text-center shadow-editorial">
              <h3 className="font-display text-xl font-bold text-charcoal">
                No matching pieces found
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-charcoal-muted">
                Try broadening your price range, size, or search keywords.
              </p>
              <button type="button" onClick={clearAllFilters} className="btn-primary mt-6">
                Reset All Filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((item) => (
                  <ProductCard key={item._id} item={item} />
                ))}
              </div>

              {/* Pagination */}
              {pagination.totalPages > 1 && (
                <div className="mt-10 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => updateFilter("page", String(page - 1))}
                    className="btn-secondary px-4 py-2 text-xs"
                  >
                    ← Prev
                  </button>

                  {[...Array(pagination.totalPages)].map((_, idx) => {
                    const p = idx + 1;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => updateFilter("page", String(p))}
                        className={`h-9 w-9 rounded-full text-xs font-semibold transition-colors ${
                          p === page
                            ? "bg-forest text-white"
                            : "border border-stone-border bg-white text-charcoal-soft hover:border-forest"
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={page >= pagination.totalPages}
                    onClick={() => updateFilter("page", String(page + 1))}
                    className="btn-secondary px-4 py-2 text-xs"
                  >
                    Next →
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default Shop;
