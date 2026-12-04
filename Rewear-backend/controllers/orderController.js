const mongoose = require("mongoose");
const Cart = require("../models/Cart");
const Item = require("../models/Item");
const Order = require("../models/Order");
const User = require("../models/User");
const WebhookEvent = require("../models/WebhookEvent");
const transporter = require("../utils/mailer");
const { notifyUser } = require("../services/notificationService");
const { deleteCacheByPrefix } = require("../utils/cache");
const { runInTransaction } = require("../utils/dbTransaction");
const razorpayService = require("../services/razorpayService");

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const SAFE_WEBHOOK_TOKEN_REGEX = /^[a-zA-Z0-9_.:-]{1,128}$/;

const toSafeObjectId = (value) => {
  if (typeof value !== "string" || !OBJECT_ID_REGEX.test(value)) {
    return null;
  }
  return new mongoose.Types.ObjectId(value);
};

const toSafeWebhookString = (value) => {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return SAFE_WEBHOOK_TOKEN_REGEX.test(trimmed) ? trimmed : "";
};
const RESERVATION_TTL_MS = 15 * 60 * 1000;
const ALLOWED_STATUS_TRANSITIONS = {
  created: ["confirmed"],
  confirmed: ["shipped"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

const sessionOpts = (session, extra = {}) =>
  session ? { ...extra, session } : extra;

const createOrderDoc = async (doc, session) => {
  if (session) {
    const created = await Order.create([doc], { session });
    return created[0];
  }
  return Order.create(doc);
};

const deriveAggregateOrderStatus = (items = [], fallback = "confirmed") => {
  if (!Array.isArray(items) || items.length === 0) return fallback;
  const statuses = items.map((line) => line.itemStatus || fallback);
  if (statuses.every((s) => s === "cancelled")) return "cancelled";
  if (statuses.every((s) => s === "delivered")) return "delivered";
  if (statuses.some((s) => s === "shipped" || s === "delivered")) return "shipped";
  if (statuses.some((s) => s === "confirmed")) return "confirmed";
  return fallback;
};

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
    await runInTransaction(async (session) => {
      const updated = await Order.findOneAndUpdate(
        { _id: expired._id, paymentStatus: "pending" },
        {
          $set: {
            paymentStatus: "failed",
            orderStatus: "cancelled",
            "items.$[].itemStatus": "cancelled",
          },
        },
        sessionOpts(session, { new: true })
      );
      if (!updated) return;

      const itemIds = updated.items.map((entry) => entry.item);
      await Item.updateMany(
        { _id: { $in: itemIds }, status: "reserved" },
        { $set: { status: "available" } },
        ...(session ? [{ session }] : [])
      );

      if (updated.walletApplied > 0) {
        await User.updateOne(
          { _id: updated.buyer },
          { $inc: { points: updated.walletApplied } },
          ...(session ? [{ session }] : [])
        );
      }
    });
  }
};
exports.releaseStaleReservations = releaseStaleReservations;

let sweeperTimer = null;
let isSweeping = false;

exports.startReservationSweeper = (intervalMs = 60 * 1000) => {
  if (sweeperTimer) return sweeperTimer;
  sweeperTimer = setInterval(async () => {
    if (isSweeping) return;
    isSweeping = true;
    try {
      await releaseStaleReservations();
    } catch (err) {
      console.error("Background reservation sweep error:", err.message);
    } finally {
      isSweeping = false;
    }
  }, intervalMs);
  sweeperTimer.unref?.();
  return sweeperTimer;
};

exports.stopReservationSweeper = () => {
  if (sweeperTimer) {
    clearInterval(sweeperTimer);
    sweeperTimer = null;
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
  const { order, creditsBySeller } = await runInTransaction(async (session) => {
    const updatedOrder = await Order.findOneAndUpdate(
      { _id: orderId, paymentStatus: "pending" },
      {
        $set: {
          paymentStatus: "paid",
          orderStatus: "confirmed",
          "items.$[].itemStatus": "confirmed",
          razorpayPaymentId: paymentDetails.razorpayPaymentId || undefined,
          razorpaySignature: paymentDetails.razorpaySignature || undefined,
          paidAt: new Date(),
        },
      },
      sessionOpts(session, { new: true })
    );

    if (!updatedOrder) {
      return { order: null, creditsBySeller: new Map() };
    }

    const itemIds = updatedOrder.items.map((entry) => entry.item);
    await Item.updateMany(
      { _id: { $in: itemIds } },
      { $set: { status: "sold" } },
      ...(session ? [{ session }] : [])
    );

    const credits = new Map();
    for (const line of updatedOrder.items) {
      const key = line.seller.toString();
      credits.set(key, (credits.get(key) || 0) + line.price);
    }

    for (const [sellerId, amount] of credits.entries()) {
      await User.updateOne(
        { _id: sellerId },
        { $inc: { points: amount } },
        ...(session ? [{ session }] : [])
      );
    }

    await Cart.updateOne(
      { user: updatedOrder.buyer },
      { $pull: { items: { item: { $in: itemIds } } } },
      ...(session ? [{ session }] : [])
    );

    return { order: updatedOrder, creditsBySeller: credits };
  });

  if (!order) {
    return Order.findById(orderId);
  }

  await deleteCacheByPrefix("catalog:");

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
exports.finalizePaidOrder = finalizePaidOrder;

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

    let candidateWallet = 0;
    if (useWallet) {
      const buyer = await User.findById(userId).select("points");
      candidateWallet = Math.min(buyer?.points || 0, subtotal);
    }

    const amountDue = subtotal - candidateWallet;
    const cleanAddress = {
      fullName: shippingAddress.fullName.trim(),
      phone: shippingAddress.phone.trim(),
      line1: shippingAddress.line1.trim(),
      line2: (shippingAddress.line2 || "").trim(),
      city: shippingAddress.city.trim(),
      state: shippingAddress.state.trim(),
      postalCode: shippingAddress.postalCode.trim(),
    };

    // Case 1: Fully covered by wallet (executed atomically inside a transaction)
    if (amountDue === 0) {
      const orderLines = lockedItems.map((item) => ({
        item: item._id,
        seller: item.uploader,
        title: item.title,
        price: item.points,
        imageUrl: (Array.isArray(item.images) && item.images[0]) || item.imageUrl || "",
        size: item.size || "",
        itemStatus: "confirmed",
      }));

      let createdOrder = null;
      let creditsBySeller = new Map();
      let walletConflict = false;

      await runInTransaction(async (session) => {
        if (candidateWallet > 0) {
          const deductedBuyer = await User.findOneAndUpdate(
            { _id: userId, points: { $gte: candidateWallet } },
            { $inc: { points: -candidateWallet } },
            sessionOpts(session, { new: true })
          );
          if (!deductedBuyer) {
            walletConflict = true;
            return;
          }
          walletApplied = candidateWallet;
        }

        createdOrder = await createOrderDoc(
          {
            buyer: userId,
            items: orderLines,
            shippingAddress: cleanAddress,
            subtotal,
            walletApplied: candidateWallet,
            amountDue: 0,
            paymentMethod: "wallet",
            paymentStatus: "paid",
            orderStatus: "confirmed",
            paidAt: new Date(),
          },
          session
        );

        const itemIds = lockedItems.map((i) => i._id);
        await Item.updateMany(
          { _id: { $in: itemIds } },
          { $set: { status: "sold" } },
          ...(session ? [{ session }] : [])
        );

        creditsBySeller = new Map();
        for (const line of orderLines) {
          const key = line.seller.toString();
          creditsBySeller.set(key, (creditsBySeller.get(key) || 0) + line.price);
        }
        for (const [sellerId, amount] of creditsBySeller.entries()) {
          await User.updateOne(
            { _id: sellerId },
            { $inc: { points: amount } },
            ...(session ? [{ session }] : [])
          );
        }

        await Cart.updateOne(
          { user: userId },
          { $pull: { items: { item: { $in: itemIds } } } },
          ...(session ? [{ session }] : [])
        );
      });

      if (walletConflict) {
        await rollbackLockedItems(0);
        return res.status(409).json({
          message: "Wallet balance changed during checkout. Please try again.",
        });
      }

      await deleteCacheByPrefix("catalog:");
      const buyer = await User.findById(userId).select("name email");
      notifySellersForOrder(createdOrder, buyer).catch(() => {});
      for (const sellerId of creditsBySeller.keys()) {
        notifyUser({
          userId: sellerId,
          type: "order",
          title: "You made a sale!",
          body: `Order #${createdOrder._id.toString().slice(-6)} confirmed. Rs. ${creditsBySeller.get(sellerId)} credited.`,
          link: "/orders",
        }).catch(() => {});
      }

      return res.status(201).json({
        message: "Order confirmed with ReWear wallet!",
        paid: true,
        order: createdOrder,
      });
    }

    // Case 2: Razorpay order required (external HTTP call runs outside DB transaction)
    const amountPaise = Math.round(amountDue * 100);
    const rzpOrder = await razorpayService.createRazorpayOrder({
      amountPaise,
      receipt: `rewear_${Date.now()}`,
      notes: {
        buyerId: userId.toString(),
        itemCount: String(lockedItems.length),
      },
    });

    const orderLines = lockedItems.map((item) => ({
      item: item._id,
      seller: item.uploader,
      title: item.title,
      price: item.points,
      imageUrl: (Array.isArray(item.images) && item.images[0]) || item.imageUrl || "",
      size: item.size || "",
      itemStatus: "created",
    }));

    let pendingOrder = null;
    let walletConflict = false;

    await runInTransaction(async (session) => {
      if (candidateWallet > 0) {
        const deductedBuyer = await User.findOneAndUpdate(
          { _id: userId, points: { $gte: candidateWallet } },
          { $inc: { points: -candidateWallet } },
          sessionOpts(session, { new: true })
        );
        if (!deductedBuyer) {
          walletConflict = true;
          return;
        }
        walletApplied = candidateWallet;
      }

      pendingOrder = await createOrderDoc(
        {
          buyer: userId,
          items: orderLines,
          shippingAddress: cleanAddress,
          subtotal,
          walletApplied: candidateWallet,
          amountDue,
          paymentMethod: candidateWallet > 0 ? "hybrid" : "razorpay",
          paymentStatus: "pending",
          orderStatus: "created",
          razorpayOrderId: rzpOrder.id,
          reservationExpiresAt: new Date(Date.now() + RESERVATION_TTL_MS),
        },
        session
      );
    });

    if (walletConflict) {
      await rollbackLockedItems(0);
      return res.status(409).json({
        message: "Wallet balance changed during checkout. Please try again.",
      });
    }

    return res.status(201).json({
      message: "Checkout initialized",
      paid: false,
      orderId: pendingOrder._id,
      razorpayKeyId: process.env.RAZORPAY_KEY_ID,
      razorpayOrderId: rzpOrder.id,
      amountPaise,
      currency: "INR",
      order: pendingOrder,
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
    const safeOrderId = toSafeObjectId(req.body?.orderId);
    const razorpay_order_id =
      typeof req.body?.razorpay_order_id === "string" ? req.body.razorpay_order_id : "";
    const razorpay_payment_id =
      typeof req.body?.razorpay_payment_id === "string" ? req.body.razorpay_payment_id : "";
    const razorpay_signature =
      typeof req.body?.razorpay_signature === "string" ? req.body.razorpay_signature : "";

    if (!safeOrderId) {
      return res.status(400).json({ message: "Valid order ID is required" });
    }

    const order = await Order.findById(safeOrderId);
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

    const valid = razorpayService.verifyPaymentSignature({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
    });

    if (!valid) {
      return res.status(400).json({ message: "Invalid payment signature" });
    }

    if (order.paymentStatus === "failed") {
      return res.status(409).json({
        message: "Reservation expired or cancelled. Any captured charge will be refunded automatically.",
      });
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
    const safeOrderId = toSafeObjectId(req.body?.orderId);
    if (!safeOrderId) {
      return res.status(400).json({ message: "Valid order ID is required" });
    }

    const cancelledOrder = await runInTransaction(async (session) => {
      const order = await Order.findOneAndUpdate(
        { _id: { $eq: safeOrderId }, buyer: req.user._id, paymentStatus: "pending" },
        {
          $set: {
            paymentStatus: "failed",
            orderStatus: "cancelled",
            "items.$[].itemStatus": "cancelled",
          },
        },
        sessionOpts(session, { new: true })
      );

      if (!order) return null;

      const itemIds = order.items.map((entry) => entry.item);
      await Item.updateMany(
        { _id: { $in: itemIds }, status: "reserved" },
        { $set: { status: "available" } },
        ...(session ? [{ session }] : [])
      );

      if (order.walletApplied > 0) {
        await User.updateOne(
          { _id: req.user._id },
          { $inc: { points: order.walletApplied } },
          ...(session ? [{ session }] : [])
        );
      }

      return order;
    });

    if (!cancelledOrder) {
      return res.status(404).json({ message: "Pending order not found" });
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

    if (!razorpayService.verifyWebhookSignature(rawBody, signature)) {
      return res.status(400).json({ message: "Invalid webhook signature" });
    }

    const event = JSON.parse(rawBody.toString("utf8"));
    const eventType = toSafeWebhookString(event?.event);
    const paymentEntity = event?.payload?.payment?.entity;
    const refundEntity = event?.payload?.refund?.entity;
    const rzpOrderId = toSafeWebhookString(
      paymentEntity?.order_id || event?.payload?.order?.entity?.id
    );
    const rzpPaymentId = toSafeWebhookString(
      paymentEntity?.id || refundEntity?.payment_id
    );
    const rzpRefundId = toSafeWebhookString(refundEntity?.id);
    const eventId =
      toSafeWebhookString(req.headers["x-razorpay-event-id"]) ||
      toSafeWebhookString(`${eventType}:${rzpOrderId}:${rzpPaymentId || rzpRefundId}`);

    if (!eventId) {
      return res.status(400).json({ message: "Invalid webhook event payload" });
    }

    // Idempotency check
    let createdWebhookEvent = null;
    try {
      createdWebhookEvent = await WebhookEvent.create({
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
      const order = await Order.findOne({ razorpayOrderId: { $eq: rzpOrderId } });
      if (order && order.paymentStatus === "pending") {
        await finalizePaidOrder(order._id, {
          razorpayPaymentId: rzpPaymentId,
        });
      } else if (order && order.paymentStatus === "failed" && rzpPaymentId) {
        // Late capture on an expired/cancelled order: trigger automatic refund
        let refund;
        try {
          refund = await razorpayService.createRazorpayRefund({
            razorpayPaymentId: rzpPaymentId,
            amountPaise: paymentEntity?.amount,
            notes: {
              orderId: order._id.toString(),
              reason: "late_capture_after_reservation_expiry",
            },
          });
        } catch (refundErr) {
          const deleteFilter = createdWebhookEvent?._id
            ? { _id: { $eq: createdWebhookEvent._id } }
            : { eventId: { $eq: eventId } };
          await WebhookEvent.deleteOne(deleteFilter).catch(() => {});
          throw refundErr;
        }

        await Order.updateOne(
          { _id: order._id, paymentStatus: "failed" },
          {
            $set: {
              paymentStatus: "refunded",
              orderStatus: "cancelled",
              razorpayPaymentId: rzpPaymentId,
              razorpayRefundId: refund?.id,
              refundedAt: new Date(),
              refundReason: "Late payment captured after reservation expired",
            },
          }
        );

        notifyUser({
          userId: order.buyer,
          type: "order",
          title: "Automatic refund initiated",
          body: `Your reservation for order #${order._id.toString().slice(-6)} expired before payment settled. A refund has been initiated.`,
          link: "/orders",
        }).catch(() => {});
      }
    } else if (eventType === "payment.failed" && rzpOrderId) {
      await runInTransaction(async (session) => {
        const order = await Order.findOneAndUpdate(
          { razorpayOrderId: { $eq: rzpOrderId }, paymentStatus: "pending" },
          {
            $set: {
              paymentStatus: "failed",
              orderStatus: "cancelled",
              "items.$[].itemStatus": "cancelled",
            },
          },
          sessionOpts(session, { new: true })
        );
        if (order) {
          await Item.updateMany(
            { _id: { $in: order.items.map((l) => l.item) }, status: "reserved" },
            { $set: { status: "available" } },
            ...(session ? [{ session }] : [])
          );
          if (order.walletApplied > 0) {
            await User.updateOne(
              { _id: order.buyer },
              { $inc: { points: order.walletApplied } },
              ...(session ? [{ session }] : [])
            );
          }
        }
      });
    } else if (eventType === "refund.processed" && (rzpPaymentId || rzpOrderId)) {
      const lookup = rzpPaymentId
        ? { razorpayPaymentId: { $eq: rzpPaymentId } }
        : { razorpayOrderId: { $eq: rzpOrderId } };
      await Order.updateOne(
        { ...lookup, paymentStatus: { $ne: "refunded" } },
        {
          $set: {
            paymentStatus: "refunded",
            orderStatus: "cancelled",
            razorpayRefundId: rzpRefundId || undefined,
            refundedAt: new Date(),
          },
        }
      );
    }

    res.json({ status: "ok" });
  } catch (err) {
    console.error("Razorpay webhook error:", err);
    res.status(500).json({ message: "Webhook processing error" });
  }
};

exports.refundOrderByAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const reason = String(req.body?.reason || "Refund issued by admin").trim().slice(0, 300);

    if (!OBJECT_ID_REGEX.test(id)) {
      return res.status(400).json({ message: "Invalid order ID format" });
    }

    const existingOrder = await Order.findById(id);
    if (!existingOrder) {
      return res.status(404).json({ message: "Order not found" });
    }

    if (existingOrder.paymentStatus === "refunded") {
      return res.status(400).json({ message: "Order is already refunded" });
    }

    if (existingOrder.paymentStatus !== "paid") {
      return res.status(400).json({ message: "Only paid orders can be refunded" });
    }

    let rzpRefund = null;
    if (existingOrder.amountDue > 0 && existingOrder.razorpayPaymentId) {
      rzpRefund = await razorpayService.createRazorpayRefund({
        razorpayPaymentId: existingOrder.razorpayPaymentId,
        amountPaise: Math.round(existingOrder.amountDue * 100),
        notes: { orderId: existingOrder._id.toString(), reason },
      });
    }

    const refundedOrder = await runInTransaction(async (session) => {
      const updated = await Order.findOneAndUpdate(
        { _id: id, paymentStatus: "paid" },
        {
          $set: {
            paymentStatus: "refunded",
            orderStatus: "cancelled",
            "items.$[].itemStatus": "cancelled",
            razorpayRefundId: rzpRefund?.id,
            refundReason: reason,
            refundedAt: new Date(),
          },
        },
        sessionOpts(session, { new: true })
      );

      if (!updated) return null;

      const itemIds = updated.items.map((l) => l.item);
      await Item.updateMany(
        { _id: { $in: itemIds }, status: { $in: ["sold", "reserved"] } },
        { $set: { status: "available" } },
        ...(session ? [{ session }] : [])
      );

      if (updated.walletApplied > 0) {
        await User.updateOne(
          { _id: updated.buyer },
          { $inc: { points: updated.walletApplied } },
          ...(session ? [{ session }] : [])
        );
      }

      const debitsBySeller = new Map();
      for (const line of updated.items) {
        const key = line.seller.toString();
        debitsBySeller.set(key, (debitsBySeller.get(key) || 0) + line.price);
      }
      for (const [sellerId, amount] of debitsBySeller.entries()) {
        await User.updateOne(
          { _id: sellerId },
          { $inc: { points: -amount } },
          ...(session ? [{ session }] : [])
        );
      }

      return updated;
    });

    if (!refundedOrder) {
      return res.status(409).json({ message: "Order could not be refunded" });
    }

    await deleteCacheByPrefix("catalog:");

    notifyUser({
      userId: refundedOrder.buyer,
      type: "order",
      title: `Order #${refundedOrder._id.toString().slice(-6)} refunded`,
      body: reason,
      link: "/orders",
    }).catch(() => {});

    res.json({ message: "Order refunded successfully", order: refundedOrder });
  } catch (err) {
    console.error("Admin refund order error:", err);
    res.status(err.statusCode || 500).json({
      message: err.message || "Failed to refund order",
    });
  }
};

exports.getMyOrders = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query?.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query?.limit, 10) || 25));
    const skip = (page - 1) * limit;

    const query = { buyer: req.user._id };
    const [orders, total] = await Promise.all([
      Order.find(query)
        .populate("items.seller", "name")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Order.countDocuments(query),
    ]);
    res.json({
      orders,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error("Get buyer orders error:", err);
    res.status(500).json({ message: "Failed to load your orders" });
  }
};

exports.getMySales = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query?.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query?.limit, 10) || 25));
    const skip = (page - 1) * limit;

    const query = {
      "items.seller": req.user._id,
      paymentStatus: "paid",
    };
    const [sales, total] = await Promise.all([
      Order.find(query)
        .populate("buyer", "name")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Order.countDocuments(query),
    ]);
    res.json({
      sales,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error("Get seller sales error:", err);
    res.status(500).json({ message: "Failed to load your sales" });
  }
};

exports.updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { orderStatus, itemId } = req.body;

    if (!OBJECT_ID_REGEX.test(id)) {
      return res.status(400).json({ message: "Invalid order ID format" });
    }

    if (itemId && !OBJECT_ID_REGEX.test(itemId)) {
      return res.status(400).json({ message: "Invalid item ID format" });
    }

    const allowedStatuses = ["confirmed", "shipped", "delivered"];
    if (!allowedStatuses.includes(orderStatus)) {
      return res.status(400).json({ message: "Invalid order status" });
    }

    const order = await Order.findById(id);
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const userId = req.user._id.toString();
    const isAdmin = req.user.role === "admin";
    const sellerLines = order.items.filter(
      (line) => line.seller.toString() === userId
    );
    const isSeller = sellerLines.length > 0;

    if (!isSeller && !isAdmin) {
      return res.status(403).json({ message: "Not authorized to update this order" });
    }

    if (order.paymentStatus !== "paid") {
      return res.status(400).json({ message: "Cannot update fulfillment on unpaid order" });
    }

    const targetLines = itemId
      ? order.items.filter((line) => line.item.toString() === itemId)
      : isAdmin
      ? order.items
      : sellerLines;

    if (targetLines.length === 0) {
      return res.status(404).json({ message: "Matching order line item not found" });
    }

    if (!isAdmin && targetLines.some((line) => line.seller.toString() !== userId)) {
      return res.status(403).json({
        message: "Not authorized to update another seller's item",
      });
    }

    for (const line of targetLines) {
      const currentStatus = line.itemStatus || order.orderStatus || "confirmed";
      const validNext = ALLOWED_STATUS_TRANSITIONS[currentStatus] || [];
      if (!validNext.includes(orderStatus)) {
        return res.status(400).json({
          message: `Cannot transition item "${line.title}" from ${currentStatus} to ${orderStatus}`,
        });
      }
    }

    for (const line of targetLines) {
      line.itemStatus = orderStatus;
    }
    order.orderStatus = deriveAggregateOrderStatus(order.items, orderStatus);
    await order.save();

    notifyUser({
      userId: order.buyer,
      type: "order",
      title: `Order #${order._id.toString().slice(-6)} ${orderStatus}`,
      body: `Fulfillment status updated to ${orderStatus}.`,
      link: "/orders",
    });

    res.json({ message: `Order marked as ${orderStatus}`, order });
  } catch (err) {
    console.error("Update order status error:", err);
    res.status(500).json({ message: "Failed to update order status" });
  }
};
