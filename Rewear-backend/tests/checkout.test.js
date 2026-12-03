const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const Item = require("../models/Item");
const Order = require("../models/Order");
const WebhookEvent = require("../models/WebhookEvent");
const razorpayService = require("../services/razorpayService");
const {
  createCheckoutOrder,
  handleRazorpayWebhook,
} = require("../controllers/orderController");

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
