const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const mongoose = require("mongoose");
const Cart = require("../models/Cart");
const Item = require("../models/Item");
const Notification = require("../models/Notification");
const Order = require("../models/Order");
const User = require("../models/User");
const WebhookEvent = require("../models/WebhookEvent");
const transporter = require("../utils/mailer");
const razorpayService = require("../services/razorpayService");
const {
  createCheckoutOrder,
  cancelPendingOrder,
  finalizePaidOrder,
  handleRazorpayWebhook,
  updateOrderStatus,
  releaseStaleReservations,
  refundOrderByAdmin,
} = require("../controllers/orderController");
const { handleSwapOrRedeem } = require("../controllers/itemController");

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

test("Razorpay payment and webhook HMAC signature verification", () => {
  process.env.RAZORPAY_KEY_SECRET = "test_key_secret";
  process.env.RAZORPAY_WEBHOOK_SECRET = "test_webhook_secret";

  const orderId = "order_ABC";
  const paymentId = "pay_XYZ";
  const sig = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  assert.equal(
    razorpayService.verifyPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: sig,
    }),
    true
  );

  assert.equal(
    razorpayService.verifyPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: "invalid_signature",
    }),
    false
  );

  const rawBody = Buffer.from(JSON.stringify({ event: "payment.captured" }));
  const whSig = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");

  assert.equal(razorpayService.verifyWebhookSignature(rawBody, whSig), true);
  assert.equal(razorpayService.verifyWebhookSignature(rawBody, "wrong"), false);
});

test("createCheckoutOrder rolls back reserved items on concurrent conflict", async () => {
  const originalOrderFind = Order.find;
  const originalFindOneAndUpdate = Item.findOneAndUpdate;
  const originalFindById = Item.findById;
  const originalUpdateMany = Item.updateMany;

  const id1 = "507f1f77bcf86cd799439011";
  const id2 = "507f1f77bcf86cd799439012";
  const buyerId = "507f1f77bcf86cd799439099";

  let lockCall = 0;
  let rollbackCalled = false;

  Order.find = async () => [];
  Item.findOneAndUpdate = async () => {
    lockCall += 1;
    if (lockCall === 1) {
      return {
        _id: id1,
        title: "Denim Jacket",
        points: 1999,
        uploader: "507f1f77bcf86cd799439055",
      };
    }
    return null;
  };
  Item.findById = () => ({ select: async () => ({ title: "Chelsea Boots" }) });
  Item.updateMany = async (filter, update) => {
    if (update?.$set?.status === "available") rollbackCalled = true;
  };

  try {
    const res = createMockRes();
    await createCheckoutOrder(
      {
        user: { _id: buyerId },
        body: {
          itemIds: [id1, id2],
          shippingAddress: {
            fullName: "Aarav",
            phone: "9876543210",
            line1: "12 MG Road",
            city: "Bengaluru",
            state: "KA",
            postalCode: "560001",
          },
        },
      },
      res
    );

    assert.equal(res.statusCode, 409);
    assert.equal(rollbackCalled, true);
    assert.match(res.body.message, /Chelsea Boots/);
  } finally {
    Order.find = originalOrderFind;
    Item.findOneAndUpdate = originalFindOneAndUpdate;
    Item.findById = originalFindById;
    Item.updateMany = originalUpdateMany;
  }
});

test("handleRazorpayWebhook ignores duplicate webhook events idempotently", async () => {
  process.env.RAZORPAY_WEBHOOK_SECRET = "test_webhook_secret";
  const originalWebhookCreate = WebhookEvent.create;

  WebhookEvent.create = async () => {
    const err = new Error("Duplicate key");
    err.code = 11000;
    throw err;
  };

  const payload = Buffer.from(
    JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_1", order_id: "order_1" } } },
    })
  );
  const sig = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(payload)
    .digest("hex");

  try {
    const res = createMockRes();
    await handleRazorpayWebhook(
      {
        headers: {
          "x-razorpay-signature": sig,
          "x-razorpay-event-id": "evt_123",
        },
        body: payload,
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.status, "duplicate_ignored");
  } finally {
    WebhookEvent.create = originalWebhookCreate;
  }
});

test("finalizePaidOrder executes inside DB session transaction and aborts on seller credit failure", async () => {
  const originalReadyDescriptor = Object.getOwnPropertyDescriptor(
    mongoose.connection,
    "readyState"
  );
  const originalStartSession = mongoose.startSession;
  const originalOrderFindOneAndUpdate = Order.findOneAndUpdate;
  const originalItemUpdateMany = Item.updateMany;
  const originalUserUpdateOne = User.updateOne;

  let txEntered = false;
  let txAborted = false;
  let sessionEnded = false;

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => 1,
  });
  mongoose.startSession = async () => ({
    async withTransaction(fn) {
      txEntered = true;
      try {
        await fn({ id: "fake-session" });
      } catch (err) {
        txAborted = true;
        throw err;
      }
    },
    async endSession() {
      sessionEnded = true;
    },
  });

  Order.findOneAndUpdate = async (filter, update, opts) => {
    assert.ok(opts.session);
    return {
      _id: "507f1f77bcf86cd799439050",
      buyer: "507f1f77bcf86cd799439051",
      items: [{ item: "507f1f77bcf86cd799439052", seller: "507f1f77bcf86cd799439053", price: 900 }],
    };
  };
  Item.updateMany = async (filter, update, opts) => {
    assert.ok(opts.session);
  };
  User.updateOne = async () => {
    throw new Error("Simulated transient write error");
  };

  try {
    await assert.rejects(
      () => finalizePaidOrder("507f1f77bcf86cd799439050"),
      /Simulated transient write error/
    );
    assert.equal(txEntered, true);
    assert.equal(txAborted, true);
    assert.equal(sessionEnded, true);
  } finally {
    if (originalReadyDescriptor) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyDescriptor);
    } else {
      delete mongoose.connection.readyState;
    }
    mongoose.startSession = originalStartSession;
    Order.findOneAndUpdate = originalOrderFindOneAndUpdate;
    Item.updateMany = originalItemUpdateMany;
    User.updateOne = originalUserUpdateOne;
  }
});

test("handleRazorpayWebhook triggers automatic refund when payment.captured arrives on expired failed order", async () => {
  process.env.RAZORPAY_WEBHOOK_SECRET = "test_webhook_secret";
  const originalWebhookCreate = WebhookEvent.create;
  const originalFindOne = Order.findOne;
  const originalOrderUpdateOne = Order.updateOne;
  const originalCreateRefund = razorpayService.createRazorpayRefund;
  const originalNotifCreate = Notification.create;

  let refundedPaymentId = null;
  let updatedFilter = null;
  let updatedSet = null;

  WebhookEvent.create = async () => ({});
  Notification.create = async () => ({});
  Order.findOne = async () => ({
    _id: "507f1f77bcf86cd799439060",
    buyer: "507f1f77bcf86cd799439061",
    paymentStatus: "failed",
    orderStatus: "cancelled",
  });
  razorpayService.createRazorpayRefund = async ({ razorpayPaymentId }) => {
    refundedPaymentId = razorpayPaymentId;
    return { id: "rfnd_auto_123" };
  };
  Order.updateOne = async (filter, update) => {
    updatedFilter = filter;
    updatedSet = update.$set;
  };

  const payload = Buffer.from(
    JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_late_99", order_id: "order_exp_99", amount: 150000 } } },
    })
  );
  const sig = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(payload)
    .digest("hex");

  try {
    const res = createMockRes();
    await handleRazorpayWebhook(
      { headers: { "x-razorpay-signature": sig, "x-razorpay-event-id": "evt_late_99" }, body: payload },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(refundedPaymentId, "pay_late_99");
    assert.equal(updatedFilter.paymentStatus, "failed");
    assert.equal(updatedSet.paymentStatus, "refunded");
    assert.equal(updatedSet.razorpayRefundId, "rfnd_auto_123");
  } finally {
    WebhookEvent.create = originalWebhookCreate;
    Order.findOne = originalFindOne;
    Order.updateOne = originalOrderUpdateOne;
    razorpayService.createRazorpayRefund = originalCreateRefund;
    Notification.create = originalNotifCreate;
  }
});

test("updateOrderStatus isolates sellers in multi-seller orders and rejects backward transitions", async () => {
  const originalFindById = Order.findById;
  const originalNotifCreate = Notification.create;
  Notification.create = async () => ({});
  const orderId = "507f1f77bcf86cd799439070";
  const sellerA = "507f1f77bcf86cd799439071";
  const sellerB = "507f1f77bcf86cd799439072";
  const itemA = "507f1f77bcf86cd799439073";
  const itemB = "507f1f77bcf86cd799439074";

  const makeOrder = () => ({
    _id: orderId,
    buyer: "507f1f77bcf86cd799439075",
    paymentStatus: "paid",
    orderStatus: "confirmed",
    items: [
      { item: itemA, seller: sellerA, title: "Jacket A", itemStatus: "confirmed" },
      { item: itemB, seller: sellerB, title: "Shirt B", itemStatus: "delivered" },
    ],
    async save() {
      return this;
    },
  });

  try {
    // 1. Seller A cannot mutate Seller B's item
    Order.findById = async () => makeOrder();
    const resForbidden = createMockRes();
    await updateOrderStatus(
      {
        params: { id: orderId },
        user: { _id: sellerA, role: "user" },
        body: { orderStatus: "shipped", itemId: itemB },
      },
      resForbidden
    );
    assert.equal(resForbidden.statusCode, 403);

    // 2. Seller B cannot transition delivered -> confirmed backwards
    Order.findById = async () => makeOrder();
    const resBackward = createMockRes();
    await updateOrderStatus(
      {
        params: { id: orderId },
        user: { _id: sellerB, role: "user" },
        body: { orderStatus: "confirmed" },
      },
      resBackward
    );
    assert.equal(resBackward.statusCode, 400);

    // 3. Seller A ships only their line item while Seller B remains delivered
    const orderDoc = makeOrder();
    Order.findById = async () => orderDoc;
    const resOk = createMockRes();
    await updateOrderStatus(
      {
        params: { id: orderId },
        user: { _id: sellerA, role: "user" },
        body: { orderStatus: "shipped" },
      },
      resOk
    );
    assert.equal(resOk.statusCode, 200);
    assert.equal(orderDoc.items[0].itemStatus, "shipped");
    assert.equal(orderDoc.items[1].itemStatus, "delivered");
    assert.equal(orderDoc.orderStatus, "shipped");
  } finally {
    Order.findById = originalFindById;
    Notification.create = originalNotifCreate;
  }
});

test("releaseStaleReservations refunds wallet only once across concurrent sweeps", async () => {
  const originalFind = Order.find;
  const originalFindOneAndUpdate = Order.findOneAndUpdate;
  const originalItemUpdateMany = Item.updateMany;
  const originalUserUpdateOne = User.updateOne;

  let claimCount = 0;
  let walletRefunds = 0;

  Order.find = async () => [
    { _id: "ord1", buyer: "buy1", items: [{ item: "it1" }], walletApplied: 500 },
  ];
  Order.findOneAndUpdate = async () => {
    claimCount += 1;
    // Only the first atomic claim succeeds; second sweep sees null
    return claimCount === 1
      ? { _id: "ord1", buyer: "buy1", items: [{ item: "it1" }], walletApplied: 500 }
      : null;
  };
  Item.updateMany = async () => {};
  User.updateOne = async () => {
    walletRefunds += 1;
  };

  try {
    await Promise.all([releaseStaleReservations(), releaseStaleReservations()]);
    assert.equal(walletRefunds, 1);
  } finally {
    Order.find = originalFind;
    Order.findOneAndUpdate = originalFindOneAndUpdate;
    Item.updateMany = originalItemUpdateMany;
    User.updateOne = originalUserUpdateOne;
  }
});

test("refundOrderByAdmin triggers Razorpay refund, restores items, and updates wallet ledgers", async () => {
  const originalFindById = Order.findById;
  const originalFindOneAndUpdate = Order.findOneAndUpdate;
  const originalItemUpdateMany = Item.updateMany;
  const originalUserUpdateOne = User.updateOne;
  const originalCreateRefund = razorpayService.createRazorpayRefund;
  const originalNotifCreate = Notification.create;
  Notification.create = async () => ({});

  const orderId = "507f1f77bcf86cd799439080";
  const walletIncrements = [];
  let rzpRefunded = false;

  Order.findById = async () => ({
    _id: orderId,
    buyer: "buyer1",
    paymentStatus: "paid",
    walletApplied: 200,
    amountDue: 800,
    razorpayPaymentId: "pay_800",
    items: [{ item: "it1", seller: "seller1", price: 1000 }],
  });
  razorpayService.createRazorpayRefund = async ({ razorpayPaymentId, amountPaise }) => {
    assert.equal(razorpayPaymentId, "pay_800");
    assert.equal(amountPaise, 80000);
    rzpRefunded = true;
    return { id: "rfnd_admin_1" };
  };
  Order.findOneAndUpdate = async () => ({
    _id: orderId,
    buyer: "buyer1",
    paymentStatus: "refunded",
    orderStatus: "cancelled",
    walletApplied: 200,
    items: [{ item: "it1", seller: "seller1", price: 1000 }],
  });
  Item.updateMany = async () => {};
  User.updateOne = async (filter, update) => {
    walletIncrements.push({ id: filter._id, delta: update.$inc.points });
  };

  try {
    const res = createMockRes();
    await refundOrderByAdmin(
      { params: { id: orderId }, body: { reason: "Damaged item" } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(rzpRefunded, true);
    assert.deepEqual(walletIncrements, [
      { id: "buyer1", delta: 200 },
      { id: "seller1", delta: -1000 },
    ]);
  } finally {
    Order.findById = originalFindById;
    Order.findOneAndUpdate = originalFindOneAndUpdate;
    Item.updateMany = originalItemUpdateMany;
    User.updateOne = originalUserUpdateOne;
    razorpayService.createRazorpayRefund = originalCreateRefund;
    Notification.create = originalNotifCreate;
  }
});

test("handleSwapOrRedeem creates a paid Order record and omits buyer email", async () => {
  const originalItemFindById = Item.findById;
  const originalUserFindById = User.findById;
  const originalUserFindOneAndUpdate = User.findOneAndUpdate;
  const originalItemFindOneAndUpdate = Item.findOneAndUpdate;
  const originalOrderCreate = Order.create;
  const originalUserFindByIdAndUpdate = User.findByIdAndUpdate;
  const originalCartUpdateOne = Cart.updateOne;
  const originalNotifCreate = Notification.create;
  const originalSendMail = transporter.sendMail;

  const itemId = "507f1f77bcf86cd799439090";
  const buyerId = "507f1f77bcf86cd799439091";
  const sellerId = "507f1f77bcf86cd799439092";
  let createdOrderPayload = null;
  let capturedEmailHtml = "";

  Notification.create = async () => ({});
  transporter.sendMail = async (opts) => {
    capturedEmailHtml = opts.html || "";
  };
  Item.findById = () => ({
    select: async () => ({
      _id: itemId,
      uploader: sellerId,
      status: "available",
      isApproved: true,
      points: 750,
      title: "Linen Shirt",
    }),
  });
  User.findById = () => ({
    select: async () => ({ _id: buyerId, name: "Buyer", location: "Mumbai", points: 1200 }),
  });
  User.findOneAndUpdate = async () => ({
    _id: buyerId,
    name: "Buyer",
    email: "private.buyer@example.com",
    points: 450,
  });
  Item.findOneAndUpdate = async () => ({
    _id: itemId,
    uploader: sellerId,
    title: "Linen Shirt",
    images: ["https://res.cloudinary.com/demo/shirt.jpg"],
    size: "M",
  });
  Order.create = async (doc) => {
    createdOrderPayload = doc;
    return { _id: "507f1f77bcf86cd799439093", ...doc };
  };
  User.findByIdAndUpdate = async () => ({
    _id: sellerId,
    name: "Seller",
    email: "seller@example.com",
    points: 750,
  });
  Cart.updateOne = async () => {};

  try {
    const res = createMockRes();
    await handleSwapOrRedeem(
      { params: { id: itemId }, user: { id: buyerId }, body: { type: "redeem" } },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(createdOrderPayload.paymentMethod, "wallet");
    assert.equal(createdOrderPayload.paymentStatus, "paid");
    assert.equal(createdOrderPayload.orderStatus, "confirmed");
    assert.equal(res.body.order.subtotal, 750);
    assert.equal(capturedEmailHtml.includes("private.buyer@example.com"), false);
  } finally {
    Item.findById = originalItemFindById;
    User.findById = originalUserFindById;
    User.findOneAndUpdate = originalUserFindOneAndUpdate;
    Item.findOneAndUpdate = originalItemFindOneAndUpdate;
    Order.create = originalOrderCreate;
    User.findByIdAndUpdate = originalUserFindByIdAndUpdate;
    Cart.updateOne = originalCartUpdateOne;
    Notification.create = originalNotifCreate;
    transporter.sendMail = originalSendMail;
  }
});

test("cancelPendingOrder rejects non-string NoSQL operator payloads with 400", async () => {
  const originalFindOneAndUpdate = Order.findOneAndUpdate;
  let dbCalled = false;
  Order.findOneAndUpdate = async () => {
    dbCalled = true;
    return null;
  };

  try {
    const res = createMockRes();
    await cancelPendingOrder(
      { user: { _id: "507f1f77bcf86cd799439011" }, body: { orderId: { $ne: null } } },
      res
    );

    assert.equal(res.statusCode, 400);
    assert.equal(dbCalled, false);
    assert.match(res.body.message, /Valid order ID is required/i);
  } finally {
    Order.findOneAndUpdate = originalFindOneAndUpdate;
  }
});
