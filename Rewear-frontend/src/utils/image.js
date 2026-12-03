import { API_ORIGIN } from "../api/client";

export const FALLBACK_ITEM_IMAGE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='750' viewBox='0 0 600 750'%3E%3Crect width='600' height='750' fill='%23F3EFE8'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%236F746E' font-family='sans-serif' font-size='22'%3EReWear%3C/text%3E%3C/svg%3E";

export function getImageUrl(imageUrl) {
  if (!imageUrl) return FALLBACK_ITEM_IMAGE;
  if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) {
    return imageUrl;
  }
  const normalized = imageUrl.startsWith("/") ? imageUrl : `/${imageUrl}`;
  return `${API_ORIGIN}${normalized}`;
}
