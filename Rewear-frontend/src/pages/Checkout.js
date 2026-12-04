import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";

const loadRazorpayScript = () => {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

function Checkout() {
  const { user, refreshUser } = useAuth();
  const { cartItems, subtotal: cartSubtotal, refreshCart } = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const buyNowId = searchParams.get("buyNow");
  const walletPreferred = searchParams.get("wallet") === "1";

  const [buyNowItem, setBuyNowItem] = useState(null);
  const [loadingBuyNow, setLoadingBuyNow] = useState(Boolean(buyNowId));

  useEffect(() => {
    if (!buyNowId) {
      setBuyNowItem(null);
      setLoadingBuyNow(false);
      return;
    }

    let isMounted = true;
    setLoadingBuyNow(true);
    api
      .get(`/items/${buyNowId}`)
      .then((res) => {
        if (isMounted) setBuyNowItem(res.data || null);
      })
      .catch((err) => {
        if (!isMounted) return;
        toast.error(getErrorMessage(err, "Item not found or unavailable."));
        navigate("/shop");
      })
      .finally(() => {
        if (isMounted) setLoadingBuyNow(false);
      });

    return () => {
      isMounted = false;
    };
  }, [buyNowId, navigate, toast]);

  const availableItems = buyNowId
    ? buyNowItem && buyNowItem.isApproved && buyNowItem.status === "available"
      ? [buyNowItem]
      : []
    : cartItems.filter((item) => item.isApproved && item.status === "available");

  const subtotal = buyNowId
    ? availableItems.reduce((sum, item) => sum + (item.points || 0), 0)
    : cartSubtotal;

  const [address, setAddress] = useState({
    fullName: user?.name || "",
    phone: "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    postalCode: "",
  });
  const [useWallet, setUseWallet] = useState(walletPreferred);
  const [submitting, setSubmitting] = useState(false);

  const walletBalance = user?.points || 0;
  const walletDiscount = useWallet ? Math.min(walletBalance, subtotal) : 0;
  const amountDue = Math.max(0, subtotal - walletDiscount);

  const handleChange = (e) => {
    setAddress((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (availableItems.length === 0) {
      toast.error("No available items in your bag.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post("/orders/checkout", {
        shippingAddress: address,
        useWallet,
        itemIds: availableItems.map((item) => item._id),
      });

      // Paid completely via wallet
      if (res.data?.paid) {
        await Promise.all([refreshUser(), refreshCart()]);
        toast.success("Order confirmed with your ReWear wallet!");
        navigate("/orders");
        return;
      }

      // Razorpay modal required
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        await api.post("/orders/cancel-payment", { orderId: res.data.orderId }).catch(() => {});
        toast.error("Unable to load Razorpay Checkout. Reservation released.");
        setSubmitting(false);
        return;
      }

      const { orderId, razorpayKeyId, razorpayOrderId, amountPaise, currency } = res.data;

      const options = {
        key: razorpayKeyId,
        amount: amountPaise,
        currency: currency || "INR",
        name: "ReWear",
        description: `Curated Wardrobe (${availableItems.length} piece${availableItems.length > 1 ? "s" : ""})`,
        order_id: razorpayOrderId,
        prefill: {
          name: address.fullName,
          email: user?.email || "",
          contact: address.phone,
        },
        theme: { color: "#1B4332" },
        handler: async (response) => {
          try {
            await api.post("/orders/verify-payment", {
              orderId,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            await Promise.all([refreshUser(), refreshCart()]);
            toast.success("Payment verified! Your order is confirmed.");
            navigate("/orders");
          } catch (verifyErr) {
            toast.error(getErrorMessage(verifyErr, "Payment verification failed."));
          } finally {
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: async () => {
            await api.post("/orders/cancel-payment", { orderId }).catch(() => {});
            await refreshUser();
            toast.info("Payment cancelled. Reserved items were released.");
            setSubmitting(false);
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", async () => {
        await api.post("/orders/cancel-payment", { orderId }).catch(() => {});
        await refreshUser();
        toast.error("Payment failed. Your items were not charged.");
        setSubmitting(false);
      });
      rzp.open();
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to initiate checkout."));
      setSubmitting(false);
    }
  };

  if (loadingBuyNow) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-96 animate-pulse rounded-3xl border border-stone-border bg-white" />
      </div>
    );
  }

  if (availableItems.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-charcoal">
          Nothing ready for checkout
        </h1>
        <p className="mt-2 text-sm text-charcoal-muted">
          Add available garments to your bag before checking out.
        </p>
        <Link to="/shop" className="btn-primary mt-6">
          Browse Catalog
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
      <div className="mb-8 flex items-center justify-between border-b border-stone-border pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-forest">
            Secure Checkout
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-charcoal">
            Shipping &amp; Payment
          </h1>
        </div>
        <Link to="/cart" className="text-sm font-semibold text-forest hover:underline">
          ← Back to Bag
        </Link>
      </div>

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Address Form */}
        <div className="rounded-3xl border border-stone-border bg-white p-6 shadow-editorial sm:p-8 lg:col-span-7">
          <h2 className="font-display text-lg font-bold text-charcoal">
            Delivery Address
          </h2>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="checkout-fullName"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                Full Name *
              </label>
              <input
                id="checkout-fullName"
                name="fullName"
                value={address.fullName}
                onChange={handleChange}
                required
                className="input-editorial"
              />
            </div>

            <div>
              <label
                htmlFor="checkout-phone"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                Phone Number *
              </label>
              <input
                id="checkout-phone"
                name="phone"
                value={address.phone}
                onChange={handleChange}
                placeholder="10-digit mobile number"
                required
                className="input-editorial"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="checkout-line1"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                Address Line 1 *
              </label>
              <input
                id="checkout-line1"
                name="line1"
                value={address.line1}
                onChange={handleChange}
                placeholder="House / Flat, Street"
                required
                className="input-editorial"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="checkout-line2"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                Address Line 2
              </label>
              <input
                id="checkout-line2"
                name="line2"
                value={address.line2}
                onChange={handleChange}
                placeholder="Landmark, Apartment (optional)"
                className="input-editorial"
              />
            </div>

            <div>
              <label
                htmlFor="checkout-city"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                City *
              </label>
              <input
                id="checkout-city"
                name="city"
                value={address.city}
                onChange={handleChange}
                required
                className="input-editorial"
              />
            </div>

            <div>
              <label
                htmlFor="checkout-state"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                State *
              </label>
              <input
                id="checkout-state"
                name="state"
                value={address.state}
                onChange={handleChange}
                required
                className="input-editorial"
              />
            </div>

            <div>
              <label
                htmlFor="checkout-postalCode"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                PIN Code *
              </label>
              <input
                id="checkout-postalCode"
                name="postalCode"
                value={address.postalCode}
                onChange={handleChange}
                required
                className="input-editorial"
              />
            </div>
          </div>
        </div>

        {/* Payment Summary */}
        <aside className="space-y-6 rounded-3xl border border-stone-border bg-white p-6 shadow-editorial lg:col-span-5">
          <h2 className="font-display text-lg font-bold text-charcoal">
            Order Review ({availableItems.length})
          </h2>

          <div className="max-h-60 space-y-3 overflow-y-auto border-b border-stone-border pb-4">
            {availableItems.map((item) => (
              <div key={item._id} className="flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-charcoal">{item.title}</p>
                  <p className="text-xs text-charcoal-muted">
                    {item.size ? `Size ${item.size}` : item.category}
                  </p>
                </div>
                <span className="shrink-0 font-semibold text-charcoal">
                  Rs. {Number(item.points || 0).toLocaleString("en-IN")}
                </span>
              </div>
            ))}
          </div>

          {/* Wallet Credit Option */}
          {walletBalance > 0 && (
            <label
              htmlFor="checkout-useWallet"
              className="flex cursor-pointer items-start gap-3 rounded-2xl border border-forest/20 bg-forest-tint/60 p-4"
            >
              <input
                id="checkout-useWallet"
                type="checkbox"
                checked={useWallet}
                onChange={(e) => setUseWallet(e.target.checked)}
                className="mt-1 h-4 w-4 accent-forest"
              />
              <div className="text-xs">
                <p className="font-semibold text-charcoal">
                  Use ReWear Wallet Balance (Rs. {walletBalance.toLocaleString("en-IN")})
                </p>
                <p className="mt-0.5 text-charcoal-soft">
                  Apply up to Rs. {Math.min(walletBalance, subtotal).toLocaleString("en-IN")} toward this order.
                </p>
              </div>
            </label>
          )}

          <div className="space-y-2 border-b border-stone-border pb-4 text-sm">
            <div className="flex justify-between text-charcoal-soft">
              <span>Subtotal</span>
              <span>Rs. {subtotal.toLocaleString("en-IN")}</span>
            </div>
            {walletDiscount > 0 && (
              <div className="flex justify-between text-forest">
                <span>Wallet Credit Applied</span>
                <span>- Rs. {walletDiscount.toLocaleString("en-IN")}</span>
              </div>
            )}
            <div className="flex justify-between text-charcoal-soft">
              <span>Shipping</span>
              <span className="font-semibold text-forest">Free</span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="font-display text-base font-bold text-charcoal">
              Amount Due
            </span>
            <span className="font-display text-2xl font-extrabold text-charcoal">
              Rs. {amountDue.toLocaleString("en-IN")}
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary w-full py-4 text-base"
          >
            {submitting
              ? "Securing Items..."
              : amountDue === 0
              ? "Confirm Order with Wallet"
              : `Pay Rs. ${amountDue.toLocaleString("en-IN")} with Razorpay`}
          </button>
        </aside>
      </form>
    </div>
  );
}

export default Checkout;
