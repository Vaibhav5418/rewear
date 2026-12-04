import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getImageUrl, getRelatedFallbackImage } from "../utils/image";
import { evaluatePassword } from "../utils/password";

function StudioIcon({ name, className = "h-3.5 w-3.5" }) {
  const props = {
    className,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.35,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    viewBox: "0 0 24 24",
    "aria-hidden": "true",
  };

  switch (name) {
    case "orders":
      return (
        <svg {...props}>
          <path d="M6 7h12l1 13H5L6 7z" />
          <path d="M9 7V5a3 3 0 016 0v2" />
        </svg>
      );
    case "swaps":
      return (
        <svg {...props}>
          <path d="M7 16l-4-4 4-4" />
          <path d="M3 12h14" />
          <path d="M17 8l4 4-4 4" />
          <path d="M21 12H7" />
        </svg>
      );
    case "messages":
      return (
        <svg {...props}>
          <path d="M4 6h16v11H7l-3 3V6z" />
        </svg>
      );
    case "closet":
      return (
        <svg {...props}>
          <path d="M3 9l2-5h14l2 5" />
          <path d="M4 9v11h16V9" />
          <path d="M10 20v-6h4v6" />
        </svg>
      );
    case "edit":
      return (
        <svg {...props}>
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" />
        </svg>
      );
    case "lock":
      return (
        <svg {...props}>
          <rect x="4" y="11" width="16" height="10" />
          <path d="M8 11V7a4 4 0 018 0v4" />
        </svg>
      );
    case "plus":
      return (
        <svg {...props}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case "admin":
      return (
        <svg {...props}>
          <path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z" />
          <path d="M9.5 12l2 2 3.5-4" />
        </svg>
      );
    case "logout":
      return (
        <svg {...props}>
          <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
          <path d="M16 17l5-5-5-5" />
          <path d="M21 12H9" />
        </svg>
      );
    case "wallet":
      return (
        <svg {...props}>
          <rect x="3" y="6" width="18" height="13" />
          <path d="M16 12.5h5" />
          <circle cx="16.5" cy="12.5" r="0.75" fill="currentColor" />
        </svg>
      );
    case "tag":
      return (
        <svg {...props}>
          <path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z" />
          <circle cx="7" cy="7" r="1" fill="currentColor" />
        </svg>
      );
    case "archive":
      return (
        <svg {...props}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
      );
    case "leaf":
      return (
        <svg {...props}>
          <path d="M11 20A7 7 0 019.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z" />
          <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
        </svg>
      );
    case "droplet":
      return (
        <svg {...props}>
          <path d="M12 2.69l5.66 5.66a8 8 0 11-11.31 0z" />
        </svg>
      );
    case "recycle":
      return (
        <svg {...props}>
          <path d="M17 2l4 4-4 4" />
          <path d="M3 11v-1a4 4 0 014-4h14" />
          <path d="M7 22l-4-4 4-4" />
          <path d="M21 13v1a4 4 0 01-4 4H3" />
        </svg>
      );
    default:
      return null;
  }
}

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
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-line border-t-forest" />
      </div>
    );
  }

  const userId = user._id || user.id;

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
      {/* Profile & Wallet Header */}
      <div className="border border-line bg-white p-6 sm:p-10">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-start">
          <div className="flex items-start gap-5">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center border border-line-strong bg-canvas-subtle font-serif text-3xl text-charcoal">
              {user.name?.charAt(0)?.toUpperCase() || "U"}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-serif text-3xl font-normal text-charcoal sm:text-4xl">
                  {user.name}
                </h1>
                {user.role === "admin" && (
                  <span className="inline-flex items-center gap-1.5 border border-forest/25 bg-forest-tint px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.16em] text-forest">
                    <StudioIcon name="admin" className="h-3 w-3" />
                    Admin
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-charcoal-muted">
                {user.email}
                {user.location ? ` · ${user.location}` : ""}
              </p>
              {user.bio && (
                <p className="mt-2.5 max-w-xl text-sm text-charcoal-soft">{user.bio}</p>
              )}
            </div>
          </div>

          {/* High-Priority Primary Actions */}
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <Link to="/add-item" className="btn-primary gap-2 px-5 py-2.5 text-[11px]">
              <StudioIcon name="plus" className="h-3.5 w-3.5" />
              List Piece
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="btn-ghost gap-2 border border-line px-4 py-2.5 text-[11px] text-terracotta hover:border-terracotta/40 hover:bg-terracotta-tint hover:text-terracotta"
            >
              <StudioIcon name="logout" className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Clean Atelier Navigation Strip */}
        <nav
          aria-label="Member studio links"
          className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-5"
        >
          <Link
            to="/orders"
            className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal-soft transition-colors hover:text-forest"
          >
            <StudioIcon name="orders" className="h-3.5 w-3.5 text-olive" />
            Orders &amp; Sales
          </Link>
          <Link
            to="/exchanges"
            className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal-soft transition-colors hover:text-forest"
          >
            <StudioIcon name="swaps" className="h-3.5 w-3.5 text-olive" />
            Exchanges
          </Link>
          <Link
            to="/messages"
            className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal-soft transition-colors hover:text-forest"
          >
            <StudioIcon name="messages" className="h-3.5 w-3.5 text-olive" />
            Messages
          </Link>
          <Link
            to={`/seller/${userId}`}
            className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-charcoal-soft transition-colors hover:text-forest"
          >
            <StudioIcon name="closet" className="h-3.5 w-3.5 text-olive" />
            Public Closet
          </Link>

          <span className="hidden h-3.5 w-[1px] bg-line sm:inline-block" aria-hidden="true" />

          <button
            type="button"
            onClick={() => {
              setEditingProfile((prev) => !prev);
              setChangingPassword(false);
            }}
            className={`inline-flex items-center gap-2 border-b pb-0.5 text-[11px] font-medium uppercase tracking-[0.16em] transition-colors ${
              editingProfile
                ? "border-forest text-forest"
                : "border-transparent text-charcoal-soft hover:text-forest"
            }`}
          >
            <StudioIcon name="edit" className="h-3.5 w-3.5 text-olive" />
            {editingProfile ? "Close Editor" : "Edit Profile"}
          </button>
          <button
            type="button"
            onClick={() => {
              setChangingPassword((prev) => !prev);
              setEditingProfile(false);
            }}
            className={`inline-flex items-center gap-2 border-b pb-0.5 text-[11px] font-medium uppercase tracking-[0.16em] transition-colors ${
              changingPassword
                ? "border-forest text-forest"
                : "border-transparent text-charcoal-soft hover:text-forest"
            }`}
          >
            <StudioIcon name="lock" className="h-3.5 w-3.5 text-olive" />
            {changingPassword ? "Close Password" : "Change Password"}
          </button>
          {user.role === "admin" && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-forest transition-colors hover:text-charcoal"
            >
              <StudioIcon name="admin" className="h-3.5 w-3.5" />
              Admin Moderation
            </Link>
          )}
        </nav>

        {/* Inline Profile Editor */}
        {editingProfile && (
          <form
            onSubmit={handleSaveProfile}
            className="mt-6 grid grid-cols-1 gap-4 border border-line bg-canvas p-6 sm:grid-cols-2"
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
            className="mt-6 grid grid-cols-1 gap-4 border border-line bg-canvas p-6 sm:grid-cols-3"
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
        <div className="mt-7 grid grid-cols-1 gap-4 border-t border-line pt-6 sm:grid-cols-3">
          <div className="flex items-start justify-between border border-line bg-canvas p-5">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-olive">
                Wallet Balance
              </p>
              <p className="mt-2 font-serif text-3xl text-forest">
                Rs. {Number(user.points || 0).toLocaleString("en-IN")}
              </p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center border border-line bg-white text-forest">
              <StudioIcon name="wallet" className="h-4 w-4" />
            </span>
          </div>

          <div className="flex items-start justify-between border border-line bg-canvas p-5">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-olive">
                Live Listings
              </p>
              <p className="mt-2 font-serif text-3xl text-charcoal">
                {liveCount}
              </p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center border border-line bg-white text-charcoal-soft">
              <StudioIcon name="tag" className="h-4 w-4" />
            </span>
          </div>

          <div className="flex items-start justify-between border border-line bg-canvas p-5">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-olive">
                Pieces Sold
              </p>
              <p className="mt-2 font-serif text-3xl text-charcoal">
                {soldCount}
              </p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center border border-line bg-white text-charcoal-soft">
              <StudioIcon name="archive" className="h-4 w-4" />
            </span>
          </div>
        </div>

        {/* Sustainability Impact Banner */}
        {impact && (
          <div className="mt-5 grid grid-cols-1 gap-5 border border-forest/20 bg-forest-tint/70 p-5 sm:grid-cols-3">
            <div className="flex items-center gap-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-forest/20 bg-white text-forest">
                <StudioIcon name="leaf" className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-forest">
                  Carbon Displaced
                </p>
                <p className="mt-0.5 font-serif text-2xl text-charcoal">
                  {impact.co2SavedKg} kg CO₂e
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-forest/20 bg-white text-forest">
                <StudioIcon name="droplet" className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-forest">
                  Water Preserved
                </p>
                <p className="mt-0.5 font-serif text-2xl text-charcoal">
                  {Number(impact.waterSavedLiters || 0).toLocaleString("en-IN")} L
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-forest/20 bg-white text-forest">
                <StudioIcon name="recycle" className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-forest">
                  Circular Garments
                </p>
                <p className="mt-0.5 font-serif text-2xl text-charcoal">
                  {impact.circularGarmentsTotal} pieces ({impact.swapsCompleted} swaps)
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* My Wardrobe Listings */}
      <section className="mt-12">
        <div className="mb-8 flex flex-col justify-between gap-4 border-b border-line pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="eyebrow-editorial">Wardrobe Inventory</p>
            <h2 className="mt-1 font-serif text-3xl text-charcoal">
              My Listed Wardrobe
            </h2>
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
                className={`border px-4 py-1.5 text-[11px] font-medium uppercase tracking-[0.14em] transition-colors ${
                  filter === tab.id
                    ? "border-forest bg-forest text-canvas"
                    : "border-line bg-white text-charcoal-soft hover:border-charcoal"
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
                className="overflow-hidden border border-line bg-white"
              >
                <div className="aspect-[3/4] animate-pulse bg-canvas-subtle" />
                <div className="space-y-3 p-4">
                  <div className="h-3 w-2/3 animate-pulse bg-canvas-muted" />
                  <div className="h-3 w-1/3 animate-pulse bg-canvas-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="border border-line bg-white p-12 text-center">
            <h3 className="font-serif text-2xl text-charcoal">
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
                  className="flex flex-col overflow-hidden border border-line bg-white"
                >
                  <Link
                    to={`/item/${item._id}`}
                    className="group relative aspect-[3/4] overflow-hidden bg-canvas-subtle"
                  >
                    <img
                      src={getImageUrl(cover, item)}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getRelatedFallbackImage(item);
                      }}
                    />
                    <span
                      className={`absolute left-3 top-3 border border-line/60 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] ${badge.cls}`}
                    >
                      {badge.text}
                    </span>
                  </Link>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-olive">
                        {item.category || "Curated"}
                      </p>
                      <Link
                        to={`/item/${item._id}`}
                        className="mt-1 line-clamp-1 block font-serif text-xl text-charcoal hover:text-forest"
                      >
                        {item.title}
                      </Link>
                      <p className="mt-1 text-xs font-medium text-charcoal">
                        Rs. {Number(item.price || item.points || 0).toLocaleString("en-IN")}
                      </p>
                    </div>

                    {!isSold && (
                      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
                        <Link
                          to={`/edit-item/${item._id}`}
                          className="border border-line px-3 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-charcoal-soft hover:border-charcoal hover:text-charcoal"
                        >
                          Edit
                        </Link>
                        {item.isApproved && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleAvailability(item)}
                            className="border border-line px-3 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-charcoal-soft hover:border-charcoal hover:text-charcoal disabled:opacity-50"
                          >
                            {item.status === "available" ? "Pause" : "Activate"}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteItem(item)}
                          className="ml-auto border border-terracotta/30 px-3 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-terracotta hover:bg-terracotta-tint disabled:opacity-50"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/45 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-listing-modal-title"
        >
          <div className="w-full max-w-md border border-line bg-white p-7 shadow-editorial-hover">
            <h2
              id="delete-listing-modal-title"
              className="font-serif text-2xl text-charcoal"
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
                className="btn-secondary px-4 py-2 text-[11px]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyItemId === confirmDeleteItem._id}
                onClick={() => handleDeleteItem(confirmDeleteItem)}
                className="border border-terracotta bg-terracotta px-5 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-white transition-colors hover:bg-terracotta/90 disabled:opacity-50"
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
