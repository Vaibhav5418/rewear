import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { useToast } from "../context/ToastContext";
import { getImageUrl, getRelatedFallbackImage } from "../utils/image";

function AdminPanel() {
  const toast = useToast();

  const [tab, setTab] = useState("moderation");
  const [moderationFilter, setModerationFilter] = useState("pending");
  const [metrics, setMetrics] = useState({
    totalUsers: 0,
    suspendedUsers: 0,
    pendingItems: 0,
    approvedItems: 0,
    rejectedItems: 0,
    soldItems: 0,
    totalOrders: 0,
    totalRevenue: 0,
  });

  const [items, setItems] = useState([]);
  const [users, setUsers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [rejectionReasons, setRejectionReasons] = useState({});

  const loadOverview = useCallback(async () => {
    try {
      const res = await api.get("/admin/overview");
      if (res.data?.metrics) setMetrics(res.data.metrics);
    } catch {
      // Handled by main loader
    }
  }, []);

  const loadModerationItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/items", {
        params: { moderation: moderationFilter, limit: 50 },
      });
      setItems(res.data?.items || []);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load listings."));
    } finally {
      setLoading(false);
    }
  }, [moderationFilter, toast]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/users");
      setUsers(res.data?.users || []);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load users."));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/orders");
      setOrders(res.data?.orders || []);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load orders."));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === "moderation") loadModerationItems();
    else if (tab === "users") loadUsers();
    else if (tab === "orders") loadOrders();
  }, [tab, loadModerationItems, loadUsers, loadOrders]);

  const handleDecision = async (item, approve) => {
    setBusyId(item._id);
    try {
      const reason = rejectionReasons[item._id] || "";
      await api.put(`/items/approve/${item._id}`, { approve, reason });
      toast.success(approve ? `Approved "${item.title}"` : `Rejected "${item.title}"`);
      await Promise.all([loadModerationItems(), loadOverview()]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update moderation status."));
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteListing = async (item) => {
    setBusyId(item._id);
    try {
      await api.delete(`/items/${item._id}`);
      toast.info(`Removed "${item.title}"`);
      await Promise.all([loadModerationItems(), loadOverview()]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete listing."));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleUserSuspend = async (targetUser) => {
    setBusyId(targetUser._id);
    try {
      const nextSuspended = !targetUser.isSuspended;
      const res = await api.patch(`/admin/users/${targetUser._id}/status`, {
        isSuspended: nextSuspended,
        reason: nextSuspended ? "Policy violation" : "",
      });
      setUsers((prev) =>
        prev.map((u) => (u._id === targetUser._id ? res.data.user : u))
      );
      toast.success(res.data.message);
      loadOverview();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update user account."));
    } finally {
      setBusyId(null);
    }
  };

  const handleOrderStatus = async (orderId, orderStatus) => {
    setBusyId(orderId);
    try {
      const res = await api.patch(`/orders/${orderId}/status`, { orderStatus });
      setOrders((prev) =>
        prev.map((o) =>
          o._id === orderId ? { ...o, orderStatus: res.data.order.orderStatus } : o
        )
      );
      toast.success(`Order updated to ${orderStatus}.`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update order status."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
      {/* Header */}
      <div className="mb-10 flex flex-col justify-between gap-4 border-b border-line pb-6 md:flex-row md:items-end">
        <div>
          <p className="eyebrow-editorial">Operations &amp; Curation</p>
          <h1 className="mt-2 font-serif text-4xl font-normal text-charcoal">
            Atelier Console
          </h1>
          <p className="mt-2 text-sm text-charcoal-muted">
            Moderate catalog provenance, manage member status, and oversee marketplace fulfillment.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: "moderation", label: `Listings (${metrics.pendingItems} pending)` },
            { id: "users", label: `Members (${metrics.totalUsers})` },
            { id: "orders", label: `Orders (${metrics.totalOrders})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`border px-4 py-2 text-[11px] font-medium uppercase tracking-[0.14em] transition-colors ${
                tab === item.id
                  ? "border-forest bg-forest text-canvas"
                  : "border-line bg-white text-charcoal-soft hover:border-charcoal"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Overview Metric Cards */}
      <div className="mb-10 grid grid-cols-2 border-t border-l border-line lg:grid-cols-4">
        <div className="border-b border-r border-line bg-white p-6">
          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-olive">
            Pending Review
          </p>
          <p className="mt-2 font-serif text-3xl text-terracotta">
            {metrics.pendingItems}
          </p>
          <p className="mt-1 text-xs text-charcoal-muted">
            {metrics.approvedItems} approved · {metrics.rejectedItems} rejected
          </p>
        </div>

        <div className="border-b border-r border-line bg-white p-6">
          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-olive">
            Marketplace GMV
          </p>
          <p className="mt-2 font-serif text-3xl text-forest">
            Rs. {Number(metrics.totalRevenue || 0).toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-charcoal-muted">
            {metrics.totalOrders} paid orders
          </p>
        </div>

        <div className="border-b border-r border-line bg-white p-6">
          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-olive">
            Sold Garments
          </p>
          <p className="mt-2 font-serif text-3xl text-charcoal">
            {metrics.soldItems}
          </p>
          <p className="mt-1 text-xs text-charcoal-muted">
            ~{metrics.soldItems * 8} kg CO₂e saved
          </p>
        </div>

        <div className="border-b border-r border-line bg-white p-6">
          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-olive">
            Members
          </p>
          <p className="mt-2 font-serif text-3xl text-charcoal">
            {metrics.totalUsers}
          </p>
          <p className="mt-1 text-xs text-charcoal-muted">
            {metrics.suspendedUsers} suspended
          </p>
        </div>
      </div>

      {/* Tab 1: Moderation */}
      {tab === "moderation" && (
        <section>
          <div className="mb-6 flex flex-wrap gap-2">
            {[
              { id: "pending", label: "Pending" },
              { id: "approved", label: "Approved" },
              { id: "rejected", label: "Rejected" },
              { id: "all", label: "All Listings" },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setModerationFilter(pill.id)}
                className={`border px-4 py-1.5 text-[11px] font-medium uppercase tracking-[0.14em] transition-colors ${
                  moderationFilter === pill.id
                    ? "border-charcoal bg-charcoal text-canvas"
                    : "border-line bg-white text-charcoal-soft hover:border-charcoal"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="space-y-4">
              {[...Array(3)].map((_, idx) => (
                <div key={idx} className="h-32 animate-pulse border border-line bg-white" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="border border-line bg-white p-14 text-center">
              <p className="font-serif text-2xl text-charcoal">
                No listings in &ldquo;{moderationFilter}&rdquo;
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => {
                const isBusy = busyId === item._id;
                const cover =
                  (Array.isArray(item.images) && item.images[0]) || item.imageUrl;

                return (
                  <div
                    key={item._id}
                    className="flex flex-col gap-5 border border-line bg-white p-5 md:flex-row md:items-center"
                  >
                    <Link to={`/item/${item._id}`} className="shrink-0">
                      <img
                        src={getImageUrl(cover, item)}
                        alt={item.title}
                        className="h-28 w-24 border border-line object-cover"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = getRelatedFallbackImage(item);
                        }}
                      />
                    </Link>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-medium uppercase tracking-[0.14em]">
                        <span className="border border-line bg-canvas-subtle px-2.5 py-0.5 text-charcoal-soft">
                          {item.category || "Uncategorized"}
                        </span>
                        <span
                          className={`border px-2.5 py-0.5 ${
                            item.moderationStatus === "approved" || item.isApproved
                              ? "border-forest/25 bg-forest-tint text-forest"
                              : item.moderationStatus === "rejected"
                              ? "border-terracotta/30 bg-terracotta-tint text-terracotta"
                              : "border-line bg-canvas-muted text-charcoal-soft"
                          }`}
                        >
                          {item.isApproved ? "approved" : item.moderationStatus || "pending"}
                        </span>
                        <span className="border border-line px-2.5 py-0.5 text-charcoal-muted">
                          {item.status}
                        </span>
                      </div>

                      <Link
                        to={`/item/${item._id}`}
                        className="block font-serif text-2xl text-charcoal hover:text-forest"
                      >
                        {item.title}
                      </Link>

                      <p className="line-clamp-2 text-sm text-charcoal-soft">
                        {item.description || "No description provided."}
                      </p>

                      <p className="text-xs text-charcoal-muted">
                        <strong className="text-charcoal">
                          Rs. {Number(item.points || 0).toLocaleString("en-IN")}
                        </strong>{" "}
                        · Seller: {item.uploader?.name || "Unknown"} ({item.uploader?.email || "—"})
                      </p>

                      {item.moderationStatus === "rejected" && item.rejectionReason && (
                        <p className="text-xs text-terracotta">
                          Rejection reason: {item.rejectionReason}
                        </p>
                      )}

                      {!item.isApproved && (
                        <input
                          type="text"
                          value={rejectionReasons[item._id] || ""}
                          onChange={(e) =>
                            setRejectionReasons((prev) => ({
                              ...prev,
                              [item._id]: e.target.value,
                            }))
                          }
                          placeholder="Optional rejection note (sent to seller)"
                          className="input-editorial mt-2 py-1.5 text-xs"
                        />
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap gap-2 md:flex-col">
                      {!item.isApproved && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDecision(item, true)}
                          className="btn-primary px-4 py-2 text-[11px]"
                        >
                          Approve
                        </button>
                      )}
                      {(item.isApproved || item.moderationStatus !== "rejected") && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDecision(item, false)}
                          className="border border-terracotta/40 bg-terracotta-tint px-4 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-terracotta hover:bg-terracotta hover:text-white disabled:opacity-50"
                        >
                          Reject
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteListing(item)}
                        className="border border-line px-4 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-charcoal-muted hover:border-terracotta hover:text-terracotta disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Users */}
      {tab === "users" && (
        <section>
          {loading ? (
            <div className="h-48 animate-pulse border border-line bg-white" />
          ) : (
            <div className="overflow-x-auto border border-line bg-white">
              <table className="min-w-full divide-y divide-line text-left text-sm">
                <thead className="bg-canvas-subtle text-[10px] font-medium uppercase tracking-[0.18em] text-olive">
                  <tr>
                    <th className="px-6 py-3.5">Member</th>
                    <th className="px-6 py-3.5">Role</th>
                    <th className="px-6 py-3.5">Wallet</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {users.map((u) => (
                    <tr key={u._id}>
                      <td className="px-6 py-4">
                        <p className="font-medium text-charcoal">{u.name}</p>
                        <p className="text-xs text-charcoal-muted">{u.email}</p>
                      </td>
                      <td className="px-6 py-4 capitalize text-charcoal-soft">{u.role}</td>
                      <td className="px-6 py-4 font-medium text-charcoal">
                        Rs. {Number(u.points || 0).toLocaleString("en-IN")}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`border px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em] ${
                            u.isSuspended
                              ? "border-terracotta/30 bg-terracotta-tint text-terracotta"
                              : "border-forest/25 bg-forest-tint text-forest"
                          }`}
                        >
                          {u.isSuspended ? "Suspended" : "Active"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {u.role !== "admin" ? (
                          <button
                            type="button"
                            disabled={busyId === u._id}
                            onClick={() => handleToggleUserSuspend(u)}
                            className={`border px-3.5 py-1.5 text-[10px] font-medium uppercase tracking-[0.14em] transition-colors ${
                              u.isSuspended
                                ? "border-forest text-forest hover:bg-forest-tint"
                                : "border-terracotta/40 text-terracotta hover:bg-terracotta-tint"
                            }`}
                          >
                            {u.isSuspended ? "Restore" : "Suspend"}
                          </button>
                        ) : (
                          <span className="text-xs text-charcoal-muted">Protected</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Tab 3: Orders */}
      {tab === "orders" && (
        <section>
          {loading ? (
            <div className="h-48 animate-pulse border border-line bg-white" />
          ) : orders.length === 0 ? (
            <div className="border border-line bg-white p-14 text-center">
              <p className="text-sm text-charcoal-muted">No orders placed yet.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <div
                  key={order._id}
                  className="flex flex-col justify-between gap-4 border border-line bg-white p-5 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-xs text-charcoal-muted">
                      Order #{order._id.slice(-8)} · {new Date(order.createdAt).toLocaleDateString()}
                    </p>
                    <p className="mt-1 font-serif text-xl text-charcoal">
                      Buyer: {order.buyer?.name || "Member"} ({order.items?.length || 0} item(s))
                    </p>
                    <p className="text-xs text-charcoal-soft">
                      Total: <strong>Rs. {Number(order.subtotal || 0).toLocaleString("en-IN")}</strong> ·{" "}
                      Payment: <span className="capitalize">{order.paymentMethod}</span> (
                      <span className="capitalize">{order.paymentStatus}</span>)
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="border border-forest/25 bg-forest-tint px-3 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-forest">
                      {order.orderStatus}
                    </span>
                    {order.paymentStatus === "paid" && order.orderStatus !== "delivered" && (
                      <select
                        value={order.orderStatus}
                        disabled={busyId === order._id}
                        onChange={(e) => handleOrderStatus(order._id, e.target.value)}
                        className="input-editorial w-auto py-1.5 text-xs"
                      >
                        <option value="confirmed">confirmed</option>
                        <option value="shipped">shipped</option>
                        <option value="delivered">delivered</option>
                      </select>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default AdminPanel;
