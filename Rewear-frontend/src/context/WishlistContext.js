import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import api, { getErrorMessage } from "../api/client";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastContext";

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const toast = useToast();

  const [wishlistItems, setWishlistItems] = useState([]);
  const [wishlistIds, setWishlistIds] = useState([]);
  const [loading, setLoading] = useState(false);

  const refreshWishlist = useCallback(async () => {
    if (!isAuthenticated) {
      setWishlistItems([]);
      setWishlistIds([]);
      return;
    }

    setLoading(true);
    try {
      const res = await api.get("/wishlist");
      setWishlistItems(res.data?.items || []);
      setWishlistIds(res.data?.itemIds || []);
    } catch {
      // Non-fatal: keep empty state if request fails
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshWishlist();
  }, [refreshWishlist]);

  const idSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);

  const isWishlisted = useCallback(
    (itemId) => idSet.has(String(itemId)),
    [idSet]
  );

  const toggleWishlist = useCallback(
    async (itemId) => {
      if (!isAuthenticated) {
        toast.info("Please sign in to save pieces to your wishlist.");
        return null;
      }

      try {
        const res = await api.post(`/wishlist/${itemId}`);
        const nextIds = res.data?.itemIds || [];
        setWishlistIds(nextIds);
        if (!res.data?.saved) {
          setWishlistItems((prev) => prev.filter((item) => item._id !== itemId));
          toast.info("Removed from wishlist.");
        } else {
          toast.success("Saved to your wishlist.");
          refreshWishlist();
        }
        return Boolean(res.data?.saved);
      } catch (err) {
        toast.error(getErrorMessage(err, "Unable to update wishlist."));
        return null;
      }
    },
    [isAuthenticated, refreshWishlist, toast]
  );

  const removeFromWishlist = useCallback(
    async (itemId) => {
      if (!isAuthenticated) return;
      try {
        const res = await api.delete(`/wishlist/${itemId}`);
        setWishlistIds(res.data?.itemIds || []);
        setWishlistItems((prev) => prev.filter((item) => item._id !== itemId));
        toast.info("Removed from wishlist.");
      } catch (err) {
        toast.error(getErrorMessage(err, "Unable to remove item."));
      }
    },
    [isAuthenticated, toast]
  );

  const value = useMemo(
    () => ({
      wishlistItems,
      wishlistIds,
      wishlistCount: wishlistIds.length,
      loading,
      isWishlisted,
      toggleWishlist,
      removeFromWishlist,
      refreshWishlist,
    }),
    [
      wishlistItems,
      wishlistIds,
      loading,
      isWishlisted,
      toggleWishlist,
      removeFromWishlist,
      refreshWishlist,
    ]
  );

  return (
    <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>
  );
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) {
    throw new Error("useWishlist must be used within a WishlistProvider");
  }
  return ctx;
}
