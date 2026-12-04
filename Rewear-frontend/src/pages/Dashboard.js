import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { FALLBACK_ITEM_IMAGE, getImageUrl } from "../utils/image";
import { evaluatePassword } from "../utils/password";

function Dashboard() {
  const { user, logout, refreshUser } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [myItems, setMyItems] = useState([]);
  const [impact, setImpact] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [busyItemId, setBusyItemId] = useState(null);

  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({ name: "", bio: "", location: "" });
  const [savingProfile, setSavingProfile] = useState(false);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(null);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (!confirmDeleteItem) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setConfirmDeleteItem(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [confirmDeleteItem]);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    Promise.all([
      refreshUser(),
      api.get("/items/user"),
      api.get("/sustainability/me").catch(() => ({ data: {} })),
    ])
      .then(([freshUser, itemsRes, impactRes]) => {
        if (!isMounted) return;
        setMyItems(Array.isArray(itemsRes.data) ? itemsRes.data : []);
        if (impactRes.data?.impact) setImpact(impactRes.data.impact);
        if (freshUser) {
          setProfileForm({
            name: freshUser.name || "",
            bio: freshUser.bio || "",
            location: freshUser.location || "",
          });
        }
      })
      .catch((err) => {
        if (isMounted) {
          toast.error(getErrorMessage(err, "Unable to load your wardrobe."));
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [refreshUser, toast]);

  const handleLogout = () => {
    logout();
    toast.info("Signed out.");
    navigate("/login");
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.patch("/users/profile", profileForm);
      await refreshUser();
      setEditingProfile(false);
      toast.success("Profile updated.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update profile."));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleAvailability = async (item) => {
    const nextStatus = item.status === "available" ? "pending" : "available";
    setBusyItemId(item._id);
    try {
      const res = await api.put(`/items/${item._id}`, { status: nextStatus });
      const updated = res.data?.item;
      setMyItems((prev) =>
        prev.map((entry) => (entry._id === item._id ? updated || { ...entry, status: nextStatus } : entry))
      );
      toast.success(
        nextStatus === "available" ? "Listing is now active." : "Listing paused."
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update listing status."));
    } finally {
      setBusyItemId(null);
    }
  };

  const handleDeleteItem = async (item) => {
    setBusyItemId(item._id);
    try {
      await api.delete(`/items/${item._id}`);
      setMyItems((prev) => prev.filter((entry) => entry._id !== item._id));
      toast.info(`Deleted "${item.title}".`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete listing."));
    } finally {
      setBusyItemId(null);
      setConfirmDeleteItem(null);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    const { isStrong } = evaluatePassword(passwordForm.newPassword);
    if (!isStrong) {
      toast.error(
        "New password must be at least 8 characters and include uppercase, lowercase, number, and special character."
      );
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }

    setSavingPassword(true);
    try {
      const res = await api.post("/auth/change-password", {
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setChangingPassword(false);
      logout();
      toast.success(
        res.data?.message || "Password updated successfully. Please sign in again."
      );
      navigate("/login");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update password."));
    } finally {
      setSavingPassword(false);
    }
  };

  const liveCount = useMemo(
    () => myItems.filter((i) => i.isApproved && i.status === "available").length,
    [myItems]
  );

  const soldCount = useMemo(
    () =>
      myItems.filter((i) => ["redeemed", "sold", "swapped"].includes(i.status)).length,
    [myItems]
  );

  const filteredItems = useMemo(() => {
    if (filter === "live") {
      return myItems.filter((i) => i.isApproved && i.status === "available");
    }
    if (filter === "pending") {
      return myItems.filter((i) => !i.isApproved || i.status === "pending");
    }
    if (filter === "sold") {
      return myItems.filter((i) => ["redeemed", "sold", "swapped"].includes(i.status));
    }
    return myItems;
  }, [myItems, filter]);

  if (!user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-stone-border border-t-forest" />
      </div>
    );
  }

  const userId = user._id || user.id;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
      {/* Profile & Wallet Header */}
      <div className="rounded-3xl border border-stone-border bg-white p-6 shadow-editorial sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-forest font-display text-2xl font-extrabold text-white">
              {user.name?.charAt(0)?.toUpperCase() || "U"}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-extrabold text-charcoal sm:text-3xl">
                  {user.name}
                </h1>
                {user.role === "admin" && (
                  <span className="rounded-full bg-forest-tint px-3 py-0.5 text-xs font-semibold text-forest">
                    Admin
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm text-charcoal-muted">
                {user.email}
                {user.location ? ` · ${user.location}` : ""}
              </p>
              {user.bio && (
                <p className="mt-2 max-w-xl text-sm text-charcoal-soft">{user.bio}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link to="/orders" className="btn-secondary px-4 py-2.5 text-xs">
              Orders &amp; Sales
            </Link>
            <Link to="/exchanges" className="btn-secondary px-4 py-2.5 text-xs">
              Exchanges
            </Link>
            <Link to="/messages" className="btn-secondary px-4 py-2.5 text-xs">
              Messages
            </Link>
            <Link to={`/seller/${userId}`} className="btn-secondary px-4 py-2.5 text-xs">
              Public Storefront
            </Link>
            <button
              type="button"
              onClick={() => {
                setEditingProfile((prev) => !prev);
                setChangingPassword(false);
              }}
              className="btn-secondary px-4 py-2.5 text-xs"
            >
              {editingProfile ? "Close Editor" : "Edit Profile"}
            </button>
            <button
              type="button"
              onClick={() => {
                setChangingPassword((prev) => !prev);
                setEditingProfile(false);
              }}
              className="btn-secondary px-4 py-2.5 text-xs"
            >
              {changingPassword ? "Close Password" : "Change Password"}
            </button>
            <Link to="/add-item" className="btn-primary px-5 py-2.5 text-xs">
              + List New Piece
            </Link>
            {user.role === "admin" && (
              <Link to="/admin" className="btn-secondary px-4 py-2.5 text-xs">
                Admin
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="btn-ghost border border-stone-border px-4 py-2.5 text-xs text-terracotta hover:bg-terracotta-tint hover:text-terracotta"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Inline Profile Editor */}
        {editingProfile && (
          <form
            onSubmit={handleSaveProfile}
            className="mt-6 grid grid-cols-1 gap-4 rounded-2xl border border-stone-border bg-canvas p-5 sm:grid-cols-2"
          >
            <div>
              <label
                htmlFor="profile-name"
                className="mb-1 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                Display Name
              </label>
              <input
                id="profile-name"
                type="text"
                value={profileForm.name}
                onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                required
                className="input-editorial py-2.5"
              />
            </div>

            <div>
              <label
                htmlFor="profile-location"
                className="mb-1 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                City / Location
              </label>
              <input
                id="profile-location"
                type="text"
                value={profileForm.location}
                onChange={(e) => setProfileForm((p) => ({ ...p, location: e.target.value }))}
                placeholder="e.g., Bengaluru, India"
                className="input-editorial py-2.5"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="profile-bio"
                className="mb-1 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                Seller Bio
              </label>
              <textarea
                id="profile-bio"
                rows={2}
                value={profileForm.bio}
                onChange={(e) => setProfileForm((p) => ({ ...p, bio: e.target.value }))}
                placeholder="Tell shoppers about your style, sizing notes, or shipping speed..."
                className="input-editorial resize-none py-2.5"
              />
            </div>

            <div className="flex justify-end gap-2 sm:col-span-2">
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="btn-ghost text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="btn-primary px-5 py-2 text-xs"
              >
                {savingProfile ? "Saving..." : "Save Profile"}
              </button>
            </div>
          </form>
        )}

        {/* Inline Change Password Form */}
        {changingPassword && (
          <form
            onSubmit={handleChangePassword}
            className="mt-6 grid grid-cols-1 gap-4 rounded-2xl border border-stone-border bg-canvas p-5 sm:grid-cols-3"
          >
            <div>
              <label
                htmlFor="dashboard-current-password"
                className="mb-1 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                Current Password
              </label>
              <input
                id="dashboard-current-password"
                type="password"
                value={passwordForm.currentPassword}
                onChange={(e) =>
                  setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))
                }
                required
                className="input-editorial py-2.5"
              />
            </div>

            <div>
              <label
                htmlFor="dashboard-new-password"
                className="mb-1 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                New Password
              </label>
              <input
                id="dashboard-new-password"
                type="password"
                value={passwordForm.newPassword}
                onChange={(e) =>
                  setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))
                }
                required
                className="input-editorial py-2.5"
              />
            </div>

            <div>
              <label
                htmlFor="dashboard-confirm-password"
                className="mb-1 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                Confirm New Password
              </label>
              <input
                id="dashboard-confirm-password"
                type="password"
                value={passwordForm.confirmPassword}
                onChange={(e) =>
                  setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))
                }
                required
                className="input-editorial py-2.5"
              />
            </div>

            <div className="flex items-center justify-between gap-2 sm:col-span-3">
              <p className="text-xs text-charcoal-muted">
                Updating your password signs out active sessions for security.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setChangingPassword(false)}
                  className="btn-ghost text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="btn-primary px-5 py-2 text-xs"
                >
                  {savingPassword ? "Updating..." : "Update Password"}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Summary Metrics */}
        <div className="mt-8 grid grid-cols-1 gap-4 border-t border-stone-border pt-6 sm:grid-cols-3">
          <div className="rounded-2xl border border-stone-border bg-canvas p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
              Wallet Balance
            </p>
            <p className="mt-2 font-display text-2xl font-extrabold text-forest">
              Rs. {Number(user.points || 0).toLocaleString("en-IN")}
            </p>
          </div>

          <div className="rounded-2xl border border-stone-border bg-canvas p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
              Live Listings
            </p>
            <p className="mt-2 font-display text-2xl font-extrabold text-charcoal">
              {liveCount}
            </p>
          </div>

          <div className="rounded-2xl border border-stone-border bg-canvas p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-charcoal-muted">
              Pieces Sold
            </p>
            <p className="mt-2 font-display text-2xl font-extrabold text-charcoal">
              {soldCount}
            </p>
          </div>
        </div>

        {/* Sustainability Impact Banner */}
        {impact && (
          <div className="mt-6 grid grid-cols-1 gap-4 rounded-2xl border border-forest/20 bg-forest-tint/70 p-5 sm:grid-cols-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-forest">
                Carbon Saved
              </p>
              <p className="mt-1 font-display text-xl font-extrabold text-charcoal">
                {impact.co2SavedKg} kg CO₂e
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-forest">
                Water Conserved
              </p>
              <p className="mt-1 font-display text-xl font-extrabold text-charcoal">
                {Number(impact.waterSavedLiters || 0).toLocaleString("en-IN")} L
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-forest">
                Circular Garments
              </p>
              <p className="mt-1 font-display text-xl font-extrabold text-charcoal">
                {impact.circularGarmentsTotal} pieces ({impact.swapsCompleted} swaps)
              </p>
            </div>
          </div>
        )}
      </div>

      {/* My Wardrobe Listings */}
      <section className="mt-10">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-2xl font-bold text-charcoal">
              My Listed Wardrobe
            </h2>
            <p className="text-sm text-charcoal-muted">
              Edit details, pause availability, or remove unsold pieces.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: "all", label: `All (${myItems.length})` },
              { id: "live", label: `Live (${liveCount})` },
              {
                id: "pending",
                label: `Pending / Paused (${myItems.filter((i) => !i.isApproved || i.status === "pending").length})`,
              },
              { id: "sold", label: `Sold (${soldCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                  filter === tab.id
                    ? "bg-forest text-white"
                    : "border border-stone-border bg-white text-charcoal-soft hover:border-forest hover:text-forest"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[...Array(4)].map((_, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-2xl border border-stone-border bg-white"
              >
                <div className="aspect-[4/5] animate-pulse bg-canvas-muted" />
                <div className="space-y-3 p-4">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-canvas-muted" />
                  <div className="h-4 w-1/3 animate-pulse rounded bg-canvas-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-3xl border border-stone-border bg-white p-12 text-center shadow-editorial">
            <h3 className="font-display text-lg font-bold text-charcoal">
              No pieces in this view yet
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-charcoal-muted">
              Upload garments from your closet to start earning circular wallet credit.
            </p>
            <Link to="/add-item" className="btn-primary mt-6">
              + List Your First Piece
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {filteredItems.map((item) => {
              const isSold = ["redeemed", "sold", "swapped"].includes(item.status);
              const isBusy = busyItemId === item._id;
              const badge = isSold
                ? { text: "Sold", cls: "bg-charcoal text-white" }
                : !item.isApproved
                ? item.moderationStatus === "rejected"
                  ? { text: "Rejected", cls: "bg-terracotta text-white" }
                  : { text: "Pending Review", cls: "bg-canvas-muted text-charcoal-soft" }
                : item.status === "pending"
                ? { text: "Paused", cls: "bg-canvas-muted text-charcoal-soft" }
                : { text: "Live", cls: "bg-forest-tint text-forest" };

              const cover =
                (Array.isArray(item.images) && item.images[0]) || item.imageUrl;

              return (
                <div
                  key={item._id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-stone-border bg-white shadow-editorial"
                >
                  <Link
                    to={`/item/${item._id}`}
                    className="group relative aspect-[4/5] overflow-hidden bg-canvas-subtle"
                  >
                    <img
                      src={getImageUrl(cover)}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_ITEM_IMAGE;
                      }}
                    />
                    <span
                      className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[11px] font-semibold ${badge.cls}`}
                    >
                      {badge.text}
                    </span>
                  </Link>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-charcoal-muted">
                        {item.category || "Curated"}
                      </p>
                      <Link
                        to={`/item/${item._id}`}
                        className="mt-1 line-clamp-1 block font-display text-base font-bold text-charcoal hover:text-forest"
                      >
                        {item.title}
                      </Link>
                      <p className="mt-1 font-display text-sm font-bold text-charcoal">
                        Rs. {Number(item.price || item.points || 0).toLocaleString("en-IN")}
                      </p>
                    </div>

                    {!isSold && (
                      <div className="mt-4 flex flex-wrap gap-2 border-t border-stone-border/70 pt-3">
                        <Link
                          to={`/edit-item/${item._id}`}
                          className="rounded-full border border-stone-border px-3 py-1 text-[11px] font-semibold text-charcoal-soft hover:border-forest hover:text-forest"
                        >
                          Edit
                        </Link>
                        {item.isApproved && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleAvailability(item)}
                            className="rounded-full border border-stone-border px-3 py-1 text-[11px] font-semibold text-charcoal-soft hover:border-forest hover:text-forest disabled:opacity-50"
                          >
                            {item.status === "available" ? "Pause" : "Activate"}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteItem(item)}
                          className="ml-auto rounded-full border border-terracotta/30 px-3 py-1 text-[11px] font-semibold text-terracotta hover:bg-terracotta-tint disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {confirmDeleteItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/40 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-listing-modal-title"
        >
          <div className="w-full max-w-md rounded-3xl border border-stone-border bg-white p-6 shadow-editorial-hover">
            <h2
              id="delete-listing-modal-title"
              className="font-display text-xl font-bold text-charcoal"
            >
              Delete Listing?
            </h2>
            <p className="mt-2 text-sm text-charcoal-soft">
              Are you sure you want to permanently remove{" "}
              <strong className="text-charcoal">&ldquo;{confirmDeleteItem.title}&rdquo;</strong>{" "}
              from your wardrobe? This action cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyItemId === confirmDeleteItem._id}
                onClick={() => handleDeleteItem(confirmDeleteItem)}
                className="rounded-full bg-terracotta px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-terracotta/90 disabled:opacity-50"
              >
                {busyItemId === confirmDeleteItem._id ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Dashboard;
