import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getImageUrl, getRelatedFallbackImage } from "../utils/image";

const STATUS_BADGE = {
  created: "border-line bg-canvas-muted text-charcoal-soft",
  confirmed: "border-forest/25 bg-forest-tint text-forest",
  shipped: "border-forest/35 bg-forest-sage text-forest",
  delivered: "border-forest bg-forest text-canvas",
  cancelled: "border-terracotta/30 bg-terracotta-tint text-terracotta",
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
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
      <div className="mb-10 flex flex-col justify-between gap-4 border-b border-line pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow-editorial">Fulfillment Archive</p>
          <h1 className="mt-2 font-serif text-4xl font-normal text-charcoal">
            Purchases &amp; Sales
          </h1>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("purchases")}
            className={`border px-5 py-2 text-[11px] font-medium uppercase tracking-[0.14em] transition-colors ${
              tab === "purchases"
                ? "border-forest bg-forest text-canvas"
                : "border-line bg-white text-charcoal-soft hover:border-charcoal"
            }`}
          >
            My Purchases ({purchases.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("sales")}
            className={`border px-5 py-2 text-[11px] font-medium uppercase tracking-[0.14em] transition-colors ${
              tab === "sales"
                ? "border-forest bg-forest text-canvas"
                : "border-line bg-white text-charcoal-soft hover:border-charcoal"
            }`}
          >
            My Sales ({sales.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[...Array(3)].map((_, idx) => (
            <div key={idx} className="h-36 animate-pulse border border-line bg-white" />
          ))}
        </div>
      ) : activeList.length === 0 ? (
        <div className="border border-line bg-white p-14 text-center">
          <h2 className="font-serif text-2xl text-charcoal">
            {tab === "purchases" ? "No purchases yet" : "No sales yet"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-charcoal-muted">
            {tab === "purchases"
              ? "Explore the curated archive to place your first order."
              : "Fulfillment details appear here once a member acquires one of your pieces."}
          </p>
          <Link to={tab === "purchases" ? "/shop" : "/add-item"} className="btn-primary mt-7">
            {tab === "purchases" ? "Discover the Collection" : "List a Piece"}
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {activeList.map((order) => (
            <div key={order._id} className="border border-line bg-white p-6">
              <div className="flex flex-col justify-between gap-3 border-b border-line pb-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <p className="text-xs text-charcoal-muted">
                    Order <span className="font-mono text-charcoal">#{order._id.slice(-8)}</span> ·{" "}
                    {new Date(order.createdAt).toLocaleDateString()}
                  </p>
                  <p className="text-[11px] uppercase tracking-[0.14em] text-charcoal-soft">
                    Payment: <span className="font-medium capitalize">{order.paymentMethod}</span> (
                    <span className="capitalize">{order.paymentStatus}</span>)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <span
                    className={`border px-3 py-1 text-[10px] font-medium uppercase tracking-[0.14em] ${
                      STATUS_BADGE[order.orderStatus] || "border-line bg-canvas-muted text-charcoal"
                    }`}
                  >
                    {order.orderStatus}
                  </span>
                  <span className="font-sans text-lg font-medium text-charcoal">
                    Rs. {Number(order.subtotal || 0).toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                {order.items.map((line, idx) => {
                  const lineStatus = line.itemStatus || order.orderStatus;
                  return (
                    <div key={`${line.item}-${idx}`} className="flex items-center gap-4">
                      <img
                        src={getImageUrl(line.imageUrl, line)}
                        alt={line.title}
                        className="h-16 w-12 shrink-0 border border-line object-cover"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = getRelatedFallbackImage(line);
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/item/${line.item}`}
                          className="truncate font-serif text-lg text-charcoal hover:text-forest"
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
                          className={`border px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em] ${
                            STATUS_BADGE[lineStatus] || "border-line bg-canvas-muted text-charcoal-soft"
                          }`}
                        >
                          {lineStatus}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 flex flex-col justify-between gap-3 border-t border-line pt-4 text-xs text-charcoal-muted sm:flex-row sm:items-center">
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
                  const canShip =
                    myLineStatuses.length > 0 && myLineStatuses.every((s) => s === "confirmed");
                  const canDeliver =
                    myLineStatuses.length > 0 && myLineStatuses.every((s) => s === "shipped");

                  return (
                    <div className="flex gap-2">
                      {canShip && (
                        <button
                          type="button"
                          disabled={updatingId === order._id}
                          onClick={() => handleStatusUpdate(order._id, "shipped")}
                          className="btn-primary px-4 py-2 text-[11px]"
                        >
                          Mark Shipped
                        </button>
                      )}
                      {canDeliver && (
                        <button
                          type="button"
                          disabled={updatingId === order._id}
                          onClick={() => handleStatusUpdate(order._id, "delivered")}
                          className="btn-primary px-4 py-2 text-[11px]"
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
