import React, { createContext, useCallback, useContext, useMemo, useState } from "react";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = "info", duration = 3500) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
    },
    [removeToast]
  );

  const toast = useMemo(
    () => ({
      success: (msg, duration) => showToast(msg, "success", duration),
      error: (msg, duration) => showToast(msg, "error", duration),
      info: (msg, duration) => showToast(msg, "info", duration),
    }),
    [showToast]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-50 flex max-w-sm flex-col gap-2.5"
      >
        {toasts.map((item) => {
          const styles =
            item.type === "success"
              ? "border-forest/25 bg-forest text-white"
              : item.type === "error"
              ? "border-terracotta/30 bg-terracotta text-white"
              : "border-stone-border bg-charcoal text-white";

          return (
            <div
              key={item.id}
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-editorial-hover transition-all duration-200 ${styles}`}
            >
              <span>{item.message}</span>
              <button
                type="button"
                onClick={() => removeToast(item.id)}
                className="rounded-md px-1.5 py-0.5 text-xs opacity-80 hover:opacity-100"
                aria-label="Dismiss notification"
              >
                ✕
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
