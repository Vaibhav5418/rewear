import { API_ORIGIN } from "../api/client";

export const FALLBACK_ITEM_IMAGE = "/images/fallback-apparel.jpg";

export function getRelatedFallbackImage(itemOrCategory) {
  const raw =
    typeof itemOrCategory === "string"
      ? itemOrCategory
      : `${itemOrCategory?.category || ""} ${itemOrCategory?.type || ""} ${itemOrCategory?.title || ""}`;
  const hint = raw.toLowerCase();

  if (/outerwear|coat|jacket|trench|blazer/.test(hint)) {
    return "/images/fallback-outerwear.jpg";
  }
  if (/accessor|footwear|shoe|boot|bag|tote|scarf|belt|jewelry/.test(hint)) {
    return "/images/fallback-accessories.jpg";
  }
  if (/women|dress|silk|skirt/.test(hint)) {
    return "/images/collection-women.jpg";
  }
  if (/men/.test(hint)) {
    return "/images/collection-men.jpg";
  }
  return "/images/fallback-apparel.jpg";
}

export function getImageUrl(imageUrl, categoryOrItem) {
  if (!imageUrl || (typeof imageUrl === "string" && !imageUrl.trim())) {
    return getRelatedFallbackImage(categoryOrItem);
  }
  if (
    imageUrl.startsWith("http://") ||
    imageUrl.startsWith("https://") ||
    imageUrl.startsWith("/images/") ||
    imageUrl.startsWith("data:")
  ) {
    return imageUrl;
  }
  const normalized = imageUrl.startsWith("/") ? imageUrl : `/${imageUrl}`;
  return `${API_ORIGIN}${normalized}`;
}
