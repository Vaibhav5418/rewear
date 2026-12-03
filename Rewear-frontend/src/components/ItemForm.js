import React, { useEffect, useState } from "react";
import { getImageUrl } from "../utils/image";

const CATEGORY_OPTIONS = [
  "Women",
  "Men",
  "Outerwear",
  "Tops",
  "Bottoms",
  "Dresses",
  "Footwear",
  "Accessories",
];

const CONDITION_OPTIONS = ["New with Tags", "Like New", "Good", "Fair"];
const GENDER_OPTIONS = ["", "Women", "Men", "Unisex"];

function ItemForm({
  initialValues = {},
  initialImages = [],
  submitLabel = "Submit Listing",
  submittingLabel = "Submitting...",
  onSubmit,
}) {
  const [formData, setFormData] = useState({
    title: initialValues.title || "",
    description: initialValues.description || "",
    category: initialValues.category || "Women",
    type: initialValues.type || "",
    brand: initialValues.brand || "",
    color: initialValues.color || "",
    gender: initialValues.gender || "",
    material: initialValues.material || "",
    measurements: initialValues.measurements || "",
    size: initialValues.size || "",
    condition: initialValues.condition || "Like New",
    tags: Array.isArray(initialValues.tags)
      ? initialValues.tags.join(", ")
      : initialValues.tags || "",
    points: initialValues.points ? String(initialValues.points) : "",
  });

  const [keptImages, setKeptImages] = useState(initialImages);
  const [newFiles, setNewFiles] = useState([]); // [{ file, previewUrl }]
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    return () => {
      newFiles.forEach((entry) => URL.revokeObjectURL(entry.previewUrl));
    };
  }, [newFiles]);

  const totalImages = keptImages.length + newFiles.length;

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleFilesAdded = (e) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;

    const allowedTypes = ["image/jpeg", "image/jpg", "image/png"];
    const remainingSlots = Math.max(0, 5 - totalImages);

    if (remainingSlots === 0) {
      setErrorMessage("Maximum 5 photos allowed per listing.");
      return;
    }

    const validEntries = [];
    for (const file of selected.slice(0, remainingSlots)) {
      if (!allowedTypes.includes(file.type)) {
        setErrorMessage("Only JPG, JPEG, and PNG images are allowed.");
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        setErrorMessage("Each image must be smaller than 5MB.");
        continue;
      }
      validEntries.push({
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (validEntries.length > 0) {
      setNewFiles((prev) => [...prev, ...validEntries]);
      setErrorMessage("");
    }
    e.target.value = "";
  };

  const removeKeptImage = (url) => {
    setKeptImages((prev) => prev.filter((item) => item !== url));
  };

  const removeNewFile = (idx) => {
    setNewFiles((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");

    if (!formData.title.trim()) {
      setErrorMessage("Please enter a garment title.");
      return;
    }

    const priceValue = Number(formData.points);
    if (!Number.isFinite(priceValue) || priceValue <= 0) {
      setErrorMessage("Please enter a valid price in Rs.");
      return;
    }

    if (totalImages === 0) {
      setErrorMessage("Please upload at least one garment photo.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        formData: { ...formData, points: priceValue },
        keptImages,
        newFiles: newFiles.map((entry) => entry.file),
      });
    } catch (err) {
      setErrorMessage(err?.message || "Failed to save listing.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="rounded-3xl border border-stone-border bg-white p-6 shadow-editorial sm:p-10">
      {errorMessage && (
        <div className="mb-6 rounded-2xl border border-terracotta/25 bg-terracotta-tint px-4 py-3 text-sm font-medium text-terracotta">
          {errorMessage}
        </div>
      )}

      <form onSubmit={handleFormSubmit} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Gallery Upload Column */}
        <div className="space-y-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
              Garment Photos * ({totalImages}/5)
            </label>
            <span className="text-[11px] text-charcoal-muted">First photo is cover</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {keptImages.map((url, idx) => (
              <div
                key={`kept-${url}-${idx}`}
                className={`relative overflow-hidden rounded-2xl border border-stone-border bg-canvas-subtle ${
                  idx === 0 ? "col-span-2 aspect-[4/4]" : "aspect-square"
                }`}
              >
                <img
                  src={getImageUrl(url)}
                  alt={`Listing ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
                {idx === 0 && (
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-forest px-2.5 py-0.5 text-[10px] font-semibold text-white">
                    Cover
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => removeKeptImage(url)}
                  className="absolute right-2.5 top-2.5 rounded-full bg-charcoal/80 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-terracotta"
                >
                  ✕
                </button>
              </div>
            ))}

            {newFiles.map((entry, idx) => {
              const isCover = keptImages.length === 0 && idx === 0;
              return (
                <div
                  key={`new-${entry.previewUrl}`}
                  className={`relative overflow-hidden rounded-2xl border border-stone-border bg-canvas-subtle ${
                    isCover ? "col-span-2 aspect-[4/4]" : "aspect-square"
                  }`}
                >
                  <img
                    src={entry.previewUrl}
                    alt={`New upload ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                  {isCover && (
                    <span className="absolute left-2.5 top-2.5 rounded-full bg-forest px-2.5 py-0.5 text-[10px] font-semibold text-white">
                      Cover
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => removeNewFile(idx)}
                    className="absolute right-2.5 top-2.5 rounded-full bg-charcoal/80 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-terracotta"
                  >
                    ✕
                  </button>
                </div>
              );
            })}

            {totalImages < 5 && (
              <label
                className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-stone-dark bg-canvas-subtle/60 p-5 text-center transition-colors hover:border-forest hover:bg-forest-tint/30 ${
                  totalImages === 0 ? "col-span-2 aspect-[4/4]" : "aspect-square"
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-forest shadow-sm">
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.75}
                      d="M12 4v16m8-8H4"
                    />
                  </svg>
                </div>
                <span className="mt-2 font-display text-xs font-bold text-charcoal">
                  {totalImages === 0 ? "Add Garment Photos" : "Add Photo"}
                </span>
                <span className="mt-0.5 text-[11px] text-charcoal-muted">
                  JPG/PNG · Max 5MB
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/jpg,image/png"
                  onChange={handleFilesAdded}
                  className="sr-only"
                />
              </label>
            )}
          </div>
        </div>

        {/* Form Fields Column */}
        <div className="space-y-4 lg:col-span-7">
          <div>
            <label htmlFor="item-title" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
              Title *
            </label>
            <input
              id="item-title"
              type="text"
              name="title"
              value={formData.title}
              onChange={handleChange}
              placeholder="e.g., Vintage Levi's 501 Straight Denim"
              required
              className="input-editorial"
            />
          </div>

          <div>
            <label htmlFor="item-desc" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
              Description
            </label>
            <textarea
              id="item-desc"
              name="description"
              value={formData.description}
              onChange={handleChange}
              rows={3}
              placeholder="Share fabric details, fit, measurements, and any signs of wear..."
              className="input-editorial resize-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="item-category" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
                Category
              </label>
              <select
                id="item-category"
                name="category"
                value={formData.category}
                onChange={handleChange}
                className="input-editorial"
              >
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="item-type" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
                Garment Type
              </label>
              <input
                id="item-type"
                type="text"
                name="type"
                value={formData.type}
                onChange={handleChange}
                placeholder="e.g., Jacket, Shirt, Sneakers"
                className="input-editorial"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="item-brand" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
                Brand
              </label>
              <input
                id="item-brand"
                type="text"
                name="brand"
                value={formData.brand}
                onChange={handleChange}
                placeholder="e.g., Levi's, Zara"
                className="input-editorial"
              />
            </div>

            <div>
              <label htmlFor="item-size" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
                Size
              </label>
              <input
                id="item-size"
                type="text"
                name="size"
                value={formData.size}
                onChange={handleChange}
                placeholder="e.g., M, UK 8"
                className="input-editorial"
              />
            </div>

            <div>
              <label htmlFor="item-condition" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
                Condition
              </label>
              <select
                id="item-condition"
                name="condition"
                value={formData.condition}
                onChange={handleChange}
                className="input-editorial"
              >
                {CONDITION_OPTIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="item-color" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
                Color
              </label>
              <input
                id="item-color"
                type="text"
                name="color"
                value={formData.color}
                onChange={handleChange}
                placeholder="e.g., Camel, Indigo"
                className="input-editorial"
              />
            </div>

            <div>
              <label htmlFor="item-material" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
                Material
              </label>
              <input
                id="item-material"
                type="text"
                name="material"
                value={formData.material}
                onChange={handleChange}
                placeholder="e.g., 100% Linen"
                className="input-editorial"
              />
            </div>

            <div>
              <label htmlFor="item-gender" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
                Department
              </label>
              <select
                id="item-gender"
                name="gender"
                value={formData.gender}
                onChange={handleChange}
                className="input-editorial"
              >
                {GENDER_OPTIONS.map((g) => (
                  <option key={g || "none"} value={g}>
                    {g || "Select..."}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="item-measurements" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
              Measurements
            </label>
            <input
              id="item-measurements"
              type="text"
              name="measurements"
              value={formData.measurements}
              onChange={handleChange}
              placeholder="e.g., Chest 40in, Length 27in"
              className="input-editorial"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="item-price" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
                Price (Rs.) *
              </label>
              <input
                id="item-price"
                type="number"
                name="points"
                value={formData.points}
                onChange={handleChange}
                placeholder="e.g., 1299"
                min="1"
                required
                className="input-editorial"
              />
            </div>

            <div>
              <label htmlFor="item-tags" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft">
                Tags
              </label>
              <input
                id="item-tags"
                type="text"
                name="tags"
                value={formData.tags}
                onChange={handleChange}
                placeholder="vintage, linen, denim"
                className="input-editorial"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-primary w-full py-3.5 text-base"
            >
              {isSubmitting ? submittingLabel : submitLabel}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export default ItemForm;
