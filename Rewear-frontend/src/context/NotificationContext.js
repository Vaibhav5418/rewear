import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import api, { API_BASE_URL } from "../api/client";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastContext";

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const toast = useToast();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshNotifications = useCallback(async () => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    try {
      const res = await api.get("/notifications");
      setNotifications(res.data?.notifications || []);
      setUnreadCount(res.data?.unreadCount ?? 0);
    } catch {
      // Non-fatal
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    let source = null;

    const connectStream = async () => {
      try {
        const res = await api.post("/notifications/stream-ticket");
        const ticket = res.data?.ticket;
        if (cancelled || !ticket) return;

        const url = `${API_BASE_URL}/notifications/stream?ticket=${encodeURIComponent(ticket)}`;
        source = new EventSource(url);

        source.addEventListener("notification", (event) => {
          try {
            const incoming = JSON.parse(event.data);
            setNotifications((prev) => [incoming, ...prev].slice(0, 30));
            setUnreadCount((prev) => prev + 1);
            if (incoming?.title) {
              toast.info(incoming.title);
            }
          } catch {
            // Ignore malformed event
          }
        });

        source.onerror = () => {
          if (source) {
            source.close();
            source = null;
          }
        };
      } catch {
        // Non-fatal: notifications remain available via GET /notifications
      }
    };

    connectStream();

    return () => {
      cancelled = true;
      if (source) {
        source.close();
      }
    };
  }, [isAuthenticated, toast]);

  const markAllRead = useCallback(async () => {
    if (!isAuthenticated || unreadCount === 0) return;
    try {
      await api.patch("/notifications/read-all");
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Non-fatal
    }
  }, [isAuthenticated, unreadCount]);

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      refreshNotifications,
      markAllRead,
    }),
    [notifications, unreadCount, refreshNotifications, markAllRead]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error("useNotifications must be used within a NotificationProvider");
  }
  return ctx;
}
