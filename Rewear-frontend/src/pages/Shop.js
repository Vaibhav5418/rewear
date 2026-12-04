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
const GENDER_FILTERS = ["Women", "Men", "Unisex"];

const SORT_OPTIONS = [
  { value: "newest", label: "Newest Arrivals" },
  { value: "popular", label: "Most Saved" },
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
  const gender = searchParams.get("gender") || "";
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
    if (gender) params.gender = gender;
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
  }, [authLoading, currentUserId, search, category, gender, size, condition, minPrice, maxPrice, sort, page]);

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
    if (gender) chips.push({ key: "gender", label: `Edit: ${gender}` });
    if (category) chips.push({ key: "category", label: `Category: ${category}` });
    if (size) chips.push({ key: "size", label: `Size: ${size}` });
    if (condition) chips.push({ key: "condition", label: `Condition: ${condition}` });
    if (minPrice) chips.push({ key: "minPrice", label: `Min Rs. ${minPrice}` });
    if (maxPrice) chips.push({ key: "maxPrice", label: `Max Rs. ${maxPrice}` });
    return chips;
  }, [search, gender, category, size, condition, minPrice, maxPrice]);

  const renderFilterControls = () => (
    <div className="space-y-7">
      {/* Department / Gender */}
      <div>
        <h3 className="text-[10px] font-medium uppercase tracking-[0.2em] text-olive">
          Department
        </h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {GENDER_FILTERS.map((gen) => {
            const active = gender.toLowerCase() === gen.toLowerCase();
            return (
              <button
                key={gen}
                type="button"
                onClick={() => updateFilter("gender", active ? "" : gen)}
                className={`border px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.14em] transition-colors ${
                  active
                    ? "border-forest bg-forest text-canvas"
                    : "border-line bg-white text-charcoal-soft hover:border-charcoal"
                }`}
              >
                {gen}
              </button>
            );
          })}
        </div>
      </div>

      {/* Category */}
      <div className="border-t border-line pt-6">
        <h3 className="text-[10px] font-medium uppercase tracking-[0.2em] text-olive">
          Category
        </h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {filterMeta.categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() =>
                updateFilter("category", category.toLowerCase() === cat.toLowerCase() ? "" : cat)
              }
              className={`border px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.14em] transition-colors ${
                category.toLowerCase() === cat.toLowerCase()
                  ? "border-forest bg-forest text-canvas"
                  : "border-line bg-white text-charcoal-soft hover:border-charcoal"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Condition */}
      <div className="border-t border-line pt-6">
        <h3 className="text-[10px] font-medium uppercase tracking-[0.2em] text-olive">
          Condition
        </h3>
        <div className="mt-3 space-y-2.5">
          {filterMeta.conditions.map((cond) => {
            const active = condition.toLowerCase() === cond.toLowerCase();
            return (
              <label key={cond} className="flex cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="radio"
                  name="condition"
                  checked={active}
                  onChange={() => updateFilter("condition", cond)}
                  className="h-3.5 w-3.5 accent-forest"
                />
                <span className={active ? "font-medium text-forest" : "text-charcoal-soft"}>
                  {cond}
                </span>
              </label>
            );
          })}
          {condition && (
            <button
              type="button"
              onClick={() => updateFilter("condition", "")}
              className="text-[11px] font-medium uppercase tracking-[0.14em] text-forest underline underline-offset-4"
            >
              Any condition
            </button>
          )}
        </div>
      </div>

      {/* Size */}
      {filterMeta.sizes.length > 0 && (
        <div className="border-t border-line pt-6">
          <h3 className="text-[10px] font-medium uppercase tracking-[0.2em] text-olive">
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
                  className={`border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "border-forest bg-forest text-canvas"
                      : "border-line bg-white text-charcoal-soft hover:border-charcoal"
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
      <form onSubmit={applyPriceFilter} className="border-t border-line pt-6">
        <h3 className="text-[10px] font-medium uppercase tracking-[0.2em] text-olive">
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
        <button type="submit" className="btn-secondary mt-3 w-full py-2.5 text-[11px]">
          Apply Price
        </button>
      </form>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
      {/* Editorial Catalog Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-line pb-8 md:flex-row md:items-end">
        <div>
          <p className="eyebrow-editorial">Curated Archive</p>
          <h1 className="mt-2 font-serif text-4xl font-normal text-charcoal sm:text-5xl">
            {gender ? `${gender}'s Collection` : category ? category : "The Collection"}
          </h1>
          <p className="mt-2 text-xs uppercase tracking-[0.14em] text-charcoal-muted">
            {loading
              ? "Searching archive..."
              : `${pagination.total} verified ${pagination.total === 1 ? "piece" : "pieces"}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <form onSubmit={handleSearchSubmit} className="flex w-full sm:w-auto">
            <input
              type="search"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Search designer, fabric, silhouette..."
              className="input-editorial border-r-0 py-2.5 sm:w-64"
            />
            <button
              type="submit"
              className="border border-forest bg-forest px-5 text-[11px] font-medium uppercase tracking-[0.16em] text-canvas transition-colors hover:bg-forest-hover"
            >
              Search
            </button>
          </form>

          <select
            value={sort}
            onChange={(e) => updateFilter("sort", e.target.value)}
            aria-label="Sort items"
            className="input-editorial w-auto py-2.5 text-xs font-medium"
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
            className="btn-secondary px-4 py-2.5 text-[11px] lg:hidden"
          >
            Filters {activeChips.length > 0 ? `(${activeChips.length})` : ""}
          </button>
        </div>
      </div>

      {/* Active Filter Chips */}
      {activeChips.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => updateFilter(chip.key, "")}
              className="inline-flex items-center gap-2 border border-line bg-canvas-subtle px-3 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-charcoal transition-colors hover:border-charcoal"
            >
              <span>{chip.label}</span>
              <span>×</span>
            </button>
          ))}
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-[11px] font-medium uppercase tracking-[0.14em] text-forest underline underline-offset-4"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Main Content Grid */}
      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:col-span-3 lg:block">
          <div className="sticky top-28 border border-line bg-white p-6">
            <div className="mb-6 flex items-center justify-between border-b border-line pb-3">
              <h2 className="font-serif text-xl text-charcoal">Refine</h2>
              {activeChips.length > 0 && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-[11px] font-medium uppercase tracking-[0.14em] text-forest hover:underline"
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
          <div className="border border-line bg-white p-6 lg:hidden">
            <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
              <h2 className="font-serif text-xl text-charcoal">Refine</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="text-[11px] uppercase tracking-[0.14em] text-charcoal-muted"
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
            <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
              {[...Array(6)].map((_, idx) => (
                <div key={idx}>
                  <div className="aspect-[3/4] animate-pulse border border-line bg-canvas-subtle" />
                  <div className="mt-3 space-y-2">
                    <div className="h-3 w-20 animate-pulse bg-canvas-muted" />
                    <div className="h-4 w-3/4 animate-pulse bg-canvas-muted" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="border border-terracotta/30 bg-terracotta-tint p-8 text-center">
              <p className="font-serif text-xl text-charcoal">{error}</p>
            </div>
          ) : items.length === 0 ? (
            <div className="border border-line bg-white p-14 text-center">
              <h3 className="font-serif text-2xl text-charcoal">
                No pieces match your current criteria
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-charcoal-muted">
                Adjust your price range, size, or department filters to explore more of the archive.
              </p>
              <button type="button" onClick={clearAllFilters} className="btn-primary mt-7">
                Reset All Filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((item) => (
                  <ProductCard key={item._id} item={item} />
                ))}
              </div>

              {/* Pagination */}
              {pagination.totalPages > 1 && (
                <div className="mt-12 flex items-center justify-center gap-2 border-t border-line pt-8">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => updateFilter("page", String(page - 1))}
                    className="btn-secondary px-4 py-2 text-[11px]"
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
                        className={`h-9 w-9 border text-xs font-medium transition-colors ${
                          p === page
                            ? "border-forest bg-forest text-canvas"
                            : "border-line bg-white text-charcoal-soft hover:border-charcoal"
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
                    className="btn-secondary px-4 py-2 text-[11px]"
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
