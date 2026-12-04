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
const SAFE_TICKET_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;

function buildValidatedStreamUrl(baseUrl, rawTicket) {
  if (typeof rawTicket !== "string" || !SAFE_TICKET_REGEX.test(rawTicket)) {
    return null;
  }
  try {
    const originBase =
      typeof window !== "undefined" ? window.location.origin : "http://localhost";
    let normalizedBase = String(baseUrl || "");
    while (normalizedBase.endsWith("/")) {
      normalizedBase = normalizedBase.slice(0, -1);
    }
    const streamUrl = new URL(`${normalizedBase}/notifications/stream`, originBase);
    if (streamUrl.protocol !== "http:" && streamUrl.protocol !== "https:") {
      return null;
    }
    streamUrl.searchParams.set("ticket", rawTicket);
    return streamUrl.toString();
  } catch {
    return null;
  }
}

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
    void refreshNotifications();
  }, [refreshNotifications]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    let source = null;

    const connectStream = async () => {
      try {
        const res = await api.post("/notifications/stream-ticket");
        const streamUrl = buildValidatedStreamUrl(API_BASE_URL, res.data?.ticket);
        if (cancelled || !streamUrl) return;

        source = new EventSource(streamUrl);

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

    void connectStream();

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
