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

const CartContext = createContext(null);
const SAFE_ITEM_ID_REGEX = /^[a-fA-F0-9]{24}$|^[a-zA-Z0-9_-]{1,64}$/;

function sanitizeItemId(itemId) {
  if (typeof itemId !== "string" && typeof itemId !== "number") return null;
  const normalized = String(itemId).trim();
  if (!SAFE_ITEM_ID_REGEX.test(normalized)) return null;
  return encodeURIComponent(normalized);
}

export function CartProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const toast = useToast();

  const [cartItems, setCartItems] = useState([]);
  const [itemIds, setItemIds] = useState([]);
  const [availableCount, setAvailableCount] = useState(0);
  const [subtotal, setSubtotal] = useState(0);
  const [loading, setLoading] = useState(false);

  const applyCartPayload = useCallback((data) => {
    setCartItems(data?.items || []);
    setItemIds(data?.itemIds || []);
    setAvailableCount(data?.availableCount ?? 0);
    setSubtotal(data?.subtotal ?? 0);
  }, []);

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated) {
      applyCartPayload({ items: [], itemIds: [], availableCount: 0, subtotal: 0 });
      return;
    }

    setLoading(true);
    try {
      const res = await api.get("/cart");
      applyCartPayload(res.data);
    } catch {
      // Non-fatal
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, applyCartPayload]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const idSet = useMemo(() => new Set(itemIds), [itemIds]);

  const inCart = useCallback(
    (itemId) => {
      const safeId = sanitizeItemId(itemId);
      return safeId ? idSet.has(safeId) : false;
    },
    [idSet]
  );

  const addToCart = useCallback(
    async (itemId) => {
      if (!isAuthenticated) {
        toast.info("Please sign in to add items to your bag.");
        return false;
      }

      const safeItemId = sanitizeItemId(itemId);
      if (!safeItemId) {
        toast.error("Invalid item identifier.");
        return false;
      }

      try {
        const res = await api.post(`/cart/${safeItemId}`);
        if (res.data?.alreadyAdded) {
          toast.info("This piece is already in your bag.");
          return true;
        }
        applyCartPayload(res.data);
        toast.success(res.data?.message || "Added to bag.");
        return true;
      } catch (err) {
        toast.error(getErrorMessage(err, "Unable to add item to bag."));
        return false;
      }
    },
    [isAuthenticated, applyCartPayload, toast]
  );

  const removeFromCart = useCallback(
    async (itemId) => {
      if (!isAuthenticated) return;
      const safeItemId = sanitizeItemId(itemId);
      if (!safeItemId) {
        toast.error("Invalid item identifier.");
        return;
      }

      try {
        const res = await api.delete(`/cart/${safeItemId}`);
        applyCartPayload(res.data);
        toast.info("Removed from bag.");
      } catch (err) {
        toast.error(getErrorMessage(err, "Unable to remove item from bag."));
      }
    },
    [isAuthenticated, applyCartPayload, toast]
  );

  const clearCart = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await api.delete("/cart");
      applyCartPayload(res.data);
    } catch {
      applyCartPayload({ items: [], itemIds: [], availableCount: 0, subtotal: 0 });
    }
  }, [isAuthenticated, applyCartPayload]);

  const value = useMemo(
    () => ({
      cartItems,
      itemIds,
      cartCount: cartItems.length,
      availableCount,
      subtotal,
      loading,
      inCart,
      addToCart,
      removeFromCart,
      clearCart,
      refreshCart,
    }),
    [
      cartItems,
      itemIds,
      availableCount,
      subtotal,
      loading,
      inCart,
      addToCart,
      removeFromCart,
      clearCart,
      refreshCart,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return ctx;
}
