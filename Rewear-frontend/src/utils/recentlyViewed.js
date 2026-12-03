const STORAGE_KEY = "rewear_recently_viewed";
const MAX_RECENT = 8;

export function getRecentlyViewed() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordRecentlyViewed(item) {
  if (!item || !item._id) return;
  try {
    const compact = {
      _id: item._id,
      title: item.title,
      imageUrl: item.imageUrl,
      images: item.images,
      points: item.points,
      category: item.category,
      brand: item.brand,
      condition: item.condition,
      size: item.size,
      uploader: item.uploader ? { _id: item.uploader._id, name: item.uploader.name } : null,
    };

    const existing = getRecentlyViewed().filter((entry) => entry._id !== item._id);
    const updated = [compact, ...existing].slice(0, MAX_RECENT);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
}
