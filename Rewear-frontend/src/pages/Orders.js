import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { FALLBACK_ITEM_IMAGE, getImageUrl } from "../utils/image";

const STATUS_BADGE = {
  created: "bg-canvas-muted text-charcoal-soft",
  confirmed: "bg-forest-tint text-forest",
  shipped: "bg-forest-sage text-forest",
  delivered: "bg-forest text-white",
  cancelled: "bg-terracotta-tint text-terracotta",
};

function Orders() {
  const { user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState("purchases");
  const [purchases, setPurchases] = useState([]);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);

  const currentUserId = user?._id || user?.id;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ordersRes, salesRes] = await Promise.all([
        api.get("/orders/my"),
        api.get("/orders/sales"),
      ]);
      setPurchases(ordersRes.data?.orders || []);
      setSales(salesRes.data?.sales || []);
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to load orders."));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStatusUpdate = async (orderId, nextStatus) => {
    setUpdatingId(orderId);
    try {
      const res = await api.patch(`/orders/${orderId}/status`, {
        orderStatus: nextStatus,
      });
      const updatedOrder = res.data?.order;
      setSales((prev) =>
        prev.map((order) =>
          order._id === orderId ? updatedOrder || { ...order, orderStatus: nextStatus } : order
        )
      );
      toast.success(`Fulfillment marked as ${nextStatus}.`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update order status."));
    } finally {
      setUpdatingId(null);
    }
  };

  const activeList = tab === "purchases" ? purchases : sales;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-stone-border pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-forest">
            Order Management
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-charcoal">
            Purchases &amp; Sales
          </h1>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("purchases")}
            className={`rounded-full px-5 py-2 text-xs font-semibold transition-colors ${
              tab === "purchases"
                ? "bg-forest text-white"
                : "border border-stone-border bg-white text-charcoal-soft hover:border-forest"
            }`}
          >
            My Purchases ({purchases.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("sales")}
            className={`rounded-full px-5 py-2 text-xs font-semibold transition-colors ${
              tab === "sales"
                ? "bg-forest text-white"
                : "border border-stone-border bg-white text-charcoal-soft hover:border-forest"
            }`}
          >
            My Sales ({sales.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[...Array(3)].map((_, idx) => (
            <div
              key={idx}
              className="h-36 animate-pulse rounded-2xl border border-stone-border bg-white"
            />
          ))}
        </div>
      ) : activeList.length === 0 ? (
        <div className="rounded-3xl border border-stone-border bg-white p-12 text-center shadow-editorial">
          <h2 className="font-display text-xl font-bold text-charcoal">
            {tab === "purchases" ? "No purchases yet" : "No sales yet"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-charcoal-muted">
            {tab === "purchases"
              ? "Explore curated pre-loved pieces to place your first order."
              : "Once a shopper buys one of your pieces, fulfillment details appear here."}
          </p>
          <Link to={tab === "purchases" ? "/shop" : "/add-item"} className="btn-primary mt-6">
            {tab === "purchases" ? "Browse Storefront" : "List a Piece"}
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {activeList.map((order) => (
            <div
              key={order._id}
              className="rounded-3xl border border-stone-border bg-white p-6 shadow-editorial"
            >
              <div className="flex flex-col justify-between gap-3 border-b border-stone-border pb-4 sm:flex-row sm:items-center">
                <div className="space-y-0.5">
                  <p className="text-xs text-charcoal-muted">
                    Order <span className="font-mono text-charcoal">#{order._id.slice(-8)}</span> ·{" "}
                    {new Date(order.createdAt).toLocaleDateString()}
                  </p>
                  <p className="text-xs text-charcoal-soft">
                    Payment: <span className="font-semibold capitalize">{order.paymentMethod}</span> (
                    <span className="capitalize">{order.paymentStatus}</span>)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                      STATUS_BADGE[order.orderStatus] || "bg-canvas-muted text-charcoal"
                    }`}
                  >
                    {order.orderStatus}
                  </span>
                  <span className="font-display text-lg font-extrabold text-charcoal">
                    Rs. {Number(order.subtotal || 0).toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {order.items.map((line, idx) => {
                  const lineStatus = line.itemStatus || order.orderStatus;
                  return (
                    <div key={`${line.item}-${idx}`} className="flex items-center gap-4">
                      <img
                        src={getImageUrl(line.imageUrl)}
                        alt={line.title}
                        className="h-16 w-14 shrink-0 rounded-xl border border-stone-border object-cover"
                        onError={(e) => {
                          e.currentTarget.src = FALLBACK_ITEM_IMAGE;
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/item/${line.item}`}
                          className="truncate font-display text-sm font-bold text-charcoal hover:text-forest"
                        >
                          {line.title}
                        </Link>
                        <p className="text-xs text-charcoal-muted">
                          {line.size ? `Size ${line.size} · ` : ""}Rs.{" "}
                          {Number(line.price || 0).toLocaleString("en-IN")}
                        </p>
                      </div>
                      {lineStatus && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                            STATUS_BADGE[lineStatus] || "bg-canvas-muted text-charcoal-soft"
                          }`}
                        >
                          {lineStatus}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-col justify-between gap-3 border-t border-stone-border pt-4 text-xs text-charcoal-muted sm:flex-row sm:items-center">
                <p>
                  Ship to: <strong className="text-charcoal">{order.shippingAddress?.fullName}</strong>,{" "}
                  {order.shippingAddress?.city}, {order.shippingAddress?.state} -{" "}
                  {order.shippingAddress?.postalCode}
                </p>

                {tab === "sales" && order.paymentStatus === "paid" && (() => {
                  const myLines = currentUserId
                    ? order.items.filter(
                        (line) =>
                          (line.seller?._id || line.seller)?.toString() ===
                          currentUserId.toString()
                      )
                    : order.items;
                  const myLineStatuses = myLines.map(
                    (line) => line.itemStatus || order.orderStatus || "confirmed"
                  );
                  const canShip = myLineStatuses.length > 0 && myLineStatuses.every((s) => s === "confirmed");
                  const canDeliver = myLineStatuses.length > 0 && myLineStatuses.every((s) => s === "shipped");

                  return (
                    <div className="flex gap-2">
                      {canShip && (
                        <button
                          type="button"
                          disabled={updatingId === order._id}
                          onClick={() => handleStatusUpdate(order._id, "shipped")}
                          className="btn-primary px-4 py-1.5 text-xs"
                        >
                          Mark Shipped
                        </button>
                      )}
                      {canDeliver && (
                        <button
                          type="button"
                          disabled={updatingId === order._id}
                          onClick={() => handleStatusUpdate(order._id, "delivered")}
                          className="btn-primary px-4 py-1.5 text-xs"
                        >
                          Mark Delivered
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Orders;
