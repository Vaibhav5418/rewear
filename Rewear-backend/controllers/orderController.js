const Cart = require("../models/Cart");
const Item = require("../models/Item");
const Order = require("../models/Order");
const User = require("../models/User");
const WebhookEvent = require("../models/WebhookEvent");
const transporter = require("../utils/mailer");
const { notifyUser } = require("../services/notificationService");
const { deleteCacheByPrefix } = require("../utils/cache");
const {
  createRazorpayOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
} = require("../services/razorpayService");

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const RESERVATION_TTL_MS = 15 * 60 * 1000;

const validateShippingAddress = (addr) => {
  if (!addr || typeof addr !== "object") return "Shipping address is required";
  const required = [
    ["fullName", "Full name"],
    ["phone", "Phone number"],
    ["line1", "Address line 1"],
    ["city", "City"],
    ["state", "State"],
    ["postalCode", "Postal code"],
  ];
  for (const [key, label] of required) {
    if (!addr[key] || !String(addr[key]).trim()) {
      return `${label} is required`;
    }
  }
  return null;
};

const releaseStaleReservations = async () => {
  const now = new Date();
  const expiredOrders = await Order.find({
    paymentStatus: "pending",
    reservationExpiresAt: { $lte: now },
  });

  for (const expired of expiredOrders) {
    const updated = await Order.findOneAndUpdate(
      { _id: expired._id, paymentStatus: "pending" },
      { $set: { paymentStatus: "failed", orderStatus: "cancelled" } },
      { new: true }
    );
    if (!updated) continue;

    const itemIds = updated.items.map((entry) => entry.item);
    await Item.updateMany(
      { _id: { $in: itemIds }, status: "reserved" },
      { $set: { status: "available" } }
    );

    if (updated.walletApplied > 0) {
      await User.updateOne(
        { _id: updated.buyer },
        { $inc: { points: updated.walletApplied } }
      );
    }
  }
};

const notifySellersForOrder = async (order, buyer) => {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) return;

  const sellerMap = new Map();
  for (const line of order.items) {
    const key = line.seller.toString();
    if (!sellerMap.has(key)) sellerMap.set(key, []);
    sellerMap.get(key).push(line);
  }

  const sellers = await User.find({
    _id: { $in: Array.from(sellerMap.keys()) },
  }).select("name email");

  for (const seller of sellers) {
    const soldLines = sellerMap.get(seller._id.toString()) || [];
    const totalCredited = soldLines.reduce((sum, l) => sum + l.price, 0);
    const titles = soldLines.map((l) => l.title).join(", ");

    try {
      await transporter.sendMail({
        from: `"Rewear Team" <${process.env.EMAIL_USER}>`,
        to: seller.email,
        subject: `Order confirmed: ${titles}`,
        html: `
          <h3>Hello ${seller.name},</h3>
          <p>Your piece(s) <strong>${titles}</strong> have been purchased by <strong>${buyer?.name || "a ReWear shopper"}</strong>.</p>
          <p><strong>Rs. ${totalCredited}</strong> has been credited to your ReWear wallet.</p>
          <p>Order ID: ${order._id}</p>
        `,
      });
    } catch (emailErr) {
      console.error("Order email notification failed:", emailErr.message);
    }
  }
};

const finalizePaidOrder = async (orderId, paymentDetails = {}) => {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, paymentStatus: "pending" },
    {
      $set: {
        paymentStatus: "paid",
        orderStatus: "confirmed",
        razorpayPaymentId: paymentDetails.razorpayPaymentId || undefined,
        razorpaySignature: paymentDetails.razorpaySignature || undefined,
        paidAt: new Date(),
      },
    },
    { new: true }
  );

  if (!order) {
    return Order.findById(orderId);
  }

  const itemIds = order.items.map((entry) => entry.item);
  await Item.updateMany(
    { _id: { $in: itemIds } },
    { $set: { status: "sold" } }
  );

  // Credit each seller's wallet balance once
  const creditsBySeller = new Map();
  for (const line of order.items) {
    const key = line.seller.toString();
    creditsBySeller.set(key, (creditsBySeller.get(key) || 0) + line.price);
  }

  await Promise.all([
    ...Array.from(creditsBySeller.entries()).map(([sellerId, amount]) =>
      User.updateOne({ _id: sellerId }, { $inc: { points: amount } })
    ),
    Cart.updateOne(
      { user: order.buyer },
      { $pull: { items: { item: { $in: itemIds } } } }
    ),
    deleteCacheByPrefix("catalog:"),
  ]);

  const buyer = await User.findById(order.buyer).select("name email");
  notifySellersForOrder(order, buyer).catch(() => {});

  for (const sellerId of creditsBySeller.keys()) {
    notifyUser({
      userId: sellerId,
      type: "order",
      title: "You made a sale!",
      body: `Order #${order._id.toString().slice(-6)} confirmed. Rs. ${creditsBySeller.get(sellerId)} credited.`,
      link: "/orders",
    });
  }

  return order;
};

exports.createCheckoutOrder = async (req, res) => {
  const userId = req.user._id;
  const { shippingAddress, useWallet = false, itemIds: requestedIds } = req.body;

  const addressError = validateShippingAddress(shippingAddress);
  if (addressError) {
    return res.status(400).json({ message: addressError });
  }

  await releaseStaleReservations().catch((err) =>
    console.error("Stale reservation cleanup error:", err.message)
  );

  let targetItemIds = [];
  if (Array.isArray(requestedIds) && requestedIds.length > 0) {
    targetItemIds = [...new Set(requestedIds.map(String))];
  } else {
    const cart = await Cart.findOne({ user: userId });
    targetItemIds = (cart?.items || []).map((entry) => entry.item.toString());
  }

  if (targetItemIds.length === 0) {
    return res.status(400).json({ message: "Your shopping bag is empty" });
  }

  for (const id of targetItemIds) {
    if (!OBJECT_ID_REGEX.test(id)) {
      return res.status(400).json({ message: "Invalid item ID in checkout request" });
    }
  }

  // Atomically lock every unique item to prevent concurrent double purchases
  const lockedItems = [];
  try {
    for (const id of targetItemIds) {
      const locked = await Item.findOneAndUpdate(
        {
          _id: id,
          status: "available",
          isApproved: true,
          uploader: { $ne: userId },
        },
        { $set: { status: "reserved" } },
        { new: true }
      );

      if (!locked) {
        const current = await Item.findById(id).select("title");
        throw new Error(
          current
            ? `"${current.title}" is no longer available for purchase.`
            : "One of the items in your bag is no longer available."
        );
      }

      lockedItems.push(locked);
    }
  } catch (lockErr) {
    if (lockedItems.length > 0) {
      await Item.updateMany(
        { _id: { $in: lockedItems.map((i) => i._id) }, status: "reserved" },
        { $set: { status: "available" } }
      );
    }
    return res.status(409).json({ message: lockErr.message });
  }

  const rollbackLockedItems = async (walletRefund = 0) => {
    await Item.updateMany(
      { _id: { $in: lockedItems.map((i) => i._id) }, status: "reserved" },
      { $set: { status: "available" } }
    );
    if (walletRefund > 0) {
      await User.updateOne({ _id: userId }, { $inc: { points: walletRefund } });
    }
  };

  let walletApplied = 0;
  try {
    const subtotal = lockedItems.reduce((sum, item) => sum + (item.points || 0), 0);

    if (useWallet) {
      const buyer = await User.findById(userId).select("points");
      const candidateWallet = Math.min(buyer?.points || 0, subtotal);
      if (candidateWallet > 0) {
        const deductedBuyer = await User.findOneAndUpdate(
          { _id: userId, points: { $gte: candidateWallet } },
          { $inc: { points: -candidateWallet } },
          { new: true }
        );
        if (!deductedBuyer) {
          await rollbackLockedItems(0);
          return res.status(409).json({
            message: "Wallet balance changed during checkout. Please try again.",
          });
        }
        walletApplied = candidateWallet;
      }
    }

    const amountDue = subtotal - walletApplied;
    const orderLines = lockedItems.map((item) => ({
      item: item._id,
      seller: item.uploader,
      title: item.title,
      price: item.points,
      imageUrl: (Array.isArray(item.images) && item.images[0]) || item.imageUrl || "",
      size: item.size || "",
    }));

    const cleanAddress = {
      fullName: shippingAddress.fullName.trim(),
      phone: shippingAddress.phone.trim(),
      line1: shippingAddress.line1.trim(),
      line2: (shippingAddress.line2 || "").trim(),
      city: shippingAddress.city.trim(),
      state: shippingAddress.state.trim(),
      postalCode: shippingAddress.postalCode.trim(),
    };

    // Case 1: Fully covered by wallet
    if (amountDue === 0) {
      const order = await Order.create({
        buyer: userId,
        items: orderLines,
        shippingAddress: cleanAddress,
        subtotal,
        walletApplied,
        amountDue: 0,
        paymentMethod: "wallet",
        paymentStatus: "pending",
        orderStatus: "created",
      });

      const finalized = await finalizePaidOrder(order._id);
      return res.status(201).json({
        message: "Order confirmed with ReWear wallet!",
        paid: true,
        order: finalized,
      });
    }

    // Case 2: Razorpay order required
    const amountPaise = Math.round(amountDue * 100);
    const rzpOrder = await createRazorpayOrder({
      amountPaise,
      receipt: `rewear_${Date.now()}`,
      notes: {
        buyerId: userId.toString(),
        itemCount: String(lockedItems.length),
      },
    });

    const order = await Order.create({
      buyer: userId,
      items: orderLines,
      shippingAddress: cleanAddress,
      subtotal,
      walletApplied,
      amountDue,
      paymentMethod: walletApplied > 0 ? "hybrid" : "razorpay",
      paymentStatus: "pending",
      orderStatus: "created",
      razorpayOrderId: rzpOrder.id,
      reservationExpiresAt: new Date(Date.now() + RESERVATION_TTL_MS),
    });

    return res.status(201).json({
      message: "Checkout initialized",
      paid: false,
      orderId: order._id,
      razorpayKeyId: process.env.RAZORPAY_KEY_ID,
      razorpayOrderId: rzpOrder.id,
      amountPaise,
      currency: "INR",
      order,
    });
  } catch (err) {
    await rollbackLockedItems(walletApplied);
    console.error("Checkout error:", err);
    return res.status(err.statusCode || 500).json({
      message: err.message || "Checkout failed. Your items have not been charged.",
    });
  }
};

exports.verifyRazorpayPayment = async (req, res) => {
  try {
    const {
      orderId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body;

    if (!orderId || !OBJECT_ID_REGEX.test(orderId)) {
      return res.status(400).json({ message: "Valid order ID is required" });
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    if (order.buyer.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not authorized for this order" });
    }

    if (order.paymentStatus === "paid") {
      return res.json({ message: "Payment already verified", order });
    }

    if (order.razorpayOrderId !== razorpay_order_id) {
      return res.status(400).json({ message: "Razorpay order mismatch" });
    }

    const valid = verifyPaymentSignature({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
    });

    if (!valid) {
      return res.status(400).json({ message: "Invalid payment signature" });
    }

    const finalized = await finalizePaidOrder(order._id, {
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
    });

    res.json({
      message: "Payment verified and order confirmed!",
      order: finalized,
    });
  } catch (err) {
    console.error("Verify payment error:", err);
    res.status(500).json({ message: "Failed to verify payment" });
  }
};

exports.cancelPendingOrder = async (req, res) => {
  try {
    const { orderId } = req.body;
    if (!orderId || !OBJECT_ID_REGEX.test(orderId)) {
      return res.status(400).json({ message: "Valid order ID is required" });
    }

    const order = await Order.findOneAndUpdate(
      { _id: orderId, buyer: req.user._id, paymentStatus: "pending" },
      { $set: { paymentStatus: "failed", orderStatus: "cancelled" } },
      { new: true }
    );

    if (!order) {
      return res.status(404).json({ message: "Pending order not found" });
    }

    const itemIds = order.items.map((entry) => entry.item);
    await Item.updateMany(
      { _id: { $in: itemIds }, status: "reserved" },
      { $set: { status: "available" } }
    );

    if (order.walletApplied > 0) {
      await User.updateOne(
        { _id: req.user._id },
        { $inc: { points: order.walletApplied } }
      );
    }

    res.json({ message: "Order cancelled and reservation released" });
  } catch (err) {
    console.error("Cancel pending order error:", err);
    res.status(500).json({ message: "Failed to cancel pending order" });
  }
};

exports.handleRazorpayWebhook = async (req, res) => {
  try {
    const signature = req.headers["x-razorpay-signature"];
    const rawBody = req.body;

    if (!verifyWebhookSignature(rawBody, signature)) {
      return res.status(400).json({ message: "Invalid webhook signature" });
    }

    const event = JSON.parse(rawBody.toString("utf8"));
    const eventType = event.event;
    const paymentEntity = event.payload?.payment?.entity;
    const rzpOrderId =
      paymentEntity?.order_id || event.payload?.order?.entity?.id;
    const rzpPaymentId = paymentEntity?.id;
    const eventId =
      req.headers["x-razorpay-event-id"] ||
      `${eventType}:${rzpOrderId || ""}:${rzpPaymentId || ""}`;

    // Idempotency check
    try {
      await WebhookEvent.create({
        eventId,
        eventType,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
      });
    } catch (dupErr) {
      if (dupErr.code === 11000) {
        return res.json({ status: "duplicate_ignored" });
      }
      throw dupErr;
    }

    if (
      (eventType === "payment.captured" || eventType === "order.paid") &&
      rzpOrderId
    ) {
      const order = await Order.findOne({ razorpayOrderId: rzpOrderId });
      if (order && order.paymentStatus === "pending") {
        await finalizePaidOrder(order._id, {
          razorpayPaymentId: rzpPaymentId,
        });
      }
    } else if (eventType === "payment.failed" && rzpOrderId) {
      const order = await Order.findOneAndUpdate(
        { razorpayOrderId: rzpOrderId, paymentStatus: "pending" },
        { $set: { paymentStatus: "failed", orderStatus: "cancelled" } },
        { new: true }
      );
      if (order) {
        await Item.updateMany(
          { _id: { $in: order.items.map((l) => l.item) }, status: "reserved" },
          { $set: { status: "available" } }
        );
        if (order.walletApplied > 0) {
          await User.updateOne(
            { _id: order.buyer },
            { $inc: { points: order.walletApplied } }
          );
        }
      }
    }

    res.json({ status: "ok" });
  } catch (err) {
    console.error("Razorpay webhook error:", err);
    res.status(500).json({ message: "Webhook processing error" });
  }
};

exports.getMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({ buyer: req.user._id })
      .populate("items.seller", "name")
      .sort({ createdAt: -1 });
    res.json({ orders });
  } catch (err) {
    console.error("Get buyer orders error:", err);
    res.status(500).json({ message: "Failed to load your orders" });
  }
};

exports.getMySales = async (req, res) => {
  try {
    const sales = await Order.find({
      "items.seller": req.user._id,
      paymentStatus: "paid",
    })
      .populate("buyer", "name")
      .sort({ createdAt: -1 });
    res.json({ sales });
  } catch (err) {
    console.error("Get seller sales error:", err);
    res.status(500).json({ message: "Failed to load your sales" });
  }
};

exports.updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { orderStatus } = req.body;

    if (!OBJECT_ID_REGEX.test(id)) {
      return res.status(400).json({ message: "Invalid order ID format" });
    }

    const allowedStatuses = ["confirmed", "shipped", "delivered"];
    if (!allowedStatuses.includes(orderStatus)) {
      return res.status(400).json({ message: "Invalid order status" });
    }

    const order = await Order.findById(id);
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const isSeller = order.items.some(
      (line) => line.seller.toString() === req.user._id.toString()
    );
    const isAdmin = req.user.role === "admin";
    if (!isSeller && !isAdmin) {
      return res.status(403).json({ message: "Not authorized to update this order" });
    }

    if (order.paymentStatus !== "paid") {
      return res.status(400).json({ message: "Cannot update fulfillment on unpaid order" });
    }

    order.orderStatus = orderStatus;
    await order.save();

    notifyUser({
      userId: order.buyer,
      type: "order",
      title: `Order #${order._id.toString().slice(-6)} ${orderStatus}`,
      body: `Your order status was updated to ${orderStatus}.`,
      link: "/orders",
    });

    res.json({ message: `Order marked as ${orderStatus}`, order });
  } catch (err) {
    console.error("Update order status error:", err);
    res.status(500).json({ message: "Failed to update order status" });
  }
};
