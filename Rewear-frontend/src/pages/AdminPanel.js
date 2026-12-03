import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { useToast } from "../context/ToastContext";
import { FALLBACK_ITEM_IMAGE, getImageUrl } from "../utils/image";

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
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
      {/* Header */}
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-stone-border pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-forest">
            Operations &amp; Moderation
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-charcoal">
            Admin Console
          </h1>
          <p className="mt-1 text-sm text-charcoal-muted">
            Moderate catalog quality, manage member accounts, and oversee marketplace orders.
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
              className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                tab === item.id
                  ? "bg-forest text-white"
                  : "border border-stone-border bg-white text-charcoal-soft hover:border-forest"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Overview Metric Cards */}
      <div className="mb-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-border bg-white p-5 shadow-editorial">
          <p className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            Pending Review
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold text-terracotta">
            {metrics.pendingItems}
          </p>
          <p className="mt-1 text-xs text-charcoal-muted">
            {metrics.approvedItems} approved · {metrics.rejectedItems} rejected
          </p>
        </div>

        <div className="rounded-2xl border border-stone-border bg-white p-5 shadow-editorial">
          <p className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            Marketplace GMV
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold text-forest">
            Rs. {Number(metrics.totalRevenue || 0).toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-charcoal-muted">
            {metrics.totalOrders} paid orders
          </p>
        </div>

        <div className="rounded-2xl border border-stone-border bg-white p-5 shadow-editorial">
          <p className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            Sold Garments
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold text-charcoal">
            {metrics.soldItems}
          </p>
          <p className="mt-1 text-xs text-charcoal-muted">
            ~{metrics.soldItems * 8} kg CO₂e saved
          </p>
        </div>

        <div className="rounded-2xl border border-stone-border bg-white p-5 shadow-editorial">
          <p className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
            Members
          </p>
          <p className="mt-2 font-display text-2xl font-extrabold text-charcoal">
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
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                  moderationFilter === pill.id
                    ? "bg-charcoal text-white"
                    : "border border-stone-border bg-white text-charcoal-soft hover:border-forest"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="space-y-4">
              {[...Array(3)].map((_, idx) => (
                <div
                  key={idx}
                  className="h-32 animate-pulse rounded-2xl border border-stone-border bg-white"
                />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-3xl border border-stone-border bg-white p-12 text-center shadow-editorial">
              <p className="font-display text-lg font-bold text-charcoal">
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
                    className="flex flex-col gap-5 rounded-2xl border border-stone-border bg-white p-5 shadow-editorial md:flex-row md:items-center"
                  >
                    <Link to={`/item/${item._id}`} className="shrink-0">
                      <img
                        src={getImageUrl(cover)}
                        alt={item.title}
                        className="h-28 w-24 rounded-xl border border-stone-border object-cover"
                        onError={(e) => {
                          e.currentTarget.src = FALLBACK_ITEM_IMAGE;
                        }}
                      />
                    </Link>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-full bg-canvas-subtle px-2.5 py-0.5 font-semibold text-charcoal-soft">
                          {item.category || "Uncategorized"}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                            item.moderationStatus === "approved" || item.isApproved
                              ? "bg-forest-tint text-forest"
                              : item.moderationStatus === "rejected"
                              ? "bg-terracotta-tint text-terracotta"
                              : "bg-canvas-muted text-charcoal-soft"
                          }`}
                        >
                          {item.isApproved
                            ? "approved"
                            : item.moderationStatus || "pending"}
                        </span>
                        <span className="rounded-full border border-stone-border px-2.5 py-0.5 capitalize text-charcoal-muted">
                          {item.status}
                        </span>
                      </div>

                      <Link
                        to={`/item/${item._id}`}
                        className="block font-display text-lg font-bold text-charcoal hover:text-forest"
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
                          className="btn-primary px-4 py-2 text-xs"
                        >
                          Approve
                        </button>
                      )}
                      {(item.isApproved || item.moderationStatus !== "rejected") && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDecision(item, false)}
                          className="rounded-full border border-terracotta/40 bg-terracotta-tint px-4 py-2 text-xs font-semibold text-terracotta hover:bg-terracotta hover:text-white disabled:opacity-50"
                        >
                          Reject
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteListing(item)}
                        className="rounded-full border border-stone-border px-4 py-2 text-xs font-semibold text-charcoal-muted hover:border-terracotta hover:text-terracotta disabled:opacity-50"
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
            <div className="h-48 animate-pulse rounded-2xl border border-stone-border bg-white" />
          ) : (
            <div className="overflow-x-auto rounded-3xl border border-stone-border bg-white shadow-editorial">
              <table className="min-w-full divide-y divide-stone-border text-left text-sm">
                <thead className="bg-canvas-subtle text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
                  <tr>
                    <th className="px-6 py-3.5">Member</th>
                    <th className="px-6 py-3.5">Role</th>
                    <th className="px-6 py-3.5">Wallet</th>
                    <th className="px-6 py-3.5">Status</th>
                    <th className="px-6 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-border">
                  {users.map((u) => (
                    <tr key={u._id}>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-charcoal">{u.name}</p>
                        <p className="text-xs text-charcoal-muted">{u.email}</p>
                      </td>
                      <td className="px-6 py-4 capitalize text-charcoal-soft">{u.role}</td>
                      <td className="px-6 py-4 font-semibold text-charcoal">
                        Rs. {Number(u.points || 0).toLocaleString("en-IN")}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            u.isSuspended
                              ? "bg-terracotta-tint text-terracotta"
                              : "bg-forest-tint text-forest"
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
                            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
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
            <div className="h-48 animate-pulse rounded-2xl border border-stone-border bg-white" />
          ) : orders.length === 0 ? (
            <div className="rounded-3xl border border-stone-border bg-white p-12 text-center shadow-editorial">
              <p className="text-sm text-charcoal-muted">No orders placed yet.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <div
                  key={order._id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-stone-border bg-white p-5 shadow-editorial sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-xs text-charcoal-muted">
                      Order #{order._id.slice(-8)} · {new Date(order.createdAt).toLocaleDateString()}
                    </p>
                    <p className="mt-1 font-display text-base font-bold text-charcoal">
                      Buyer: {order.buyer?.name || "Member"} ({order.items?.length || 0} item(s))
                    </p>
                    <p className="text-xs text-charcoal-soft">
                      Total: <strong>Rs. {Number(order.subtotal || 0).toLocaleString("en-IN")}</strong> ·{" "}
                      Payment: <span className="capitalize">{order.paymentMethod}</span> (
                      <span className="capitalize">{order.paymentStatus}</span>)
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="rounded-full bg-forest-tint px-3 py-1 text-xs font-semibold capitalize text-forest">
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
