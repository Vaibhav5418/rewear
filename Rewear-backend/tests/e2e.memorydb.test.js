const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");

const app = require("../index");
const User = require("../models/User");
const Item = require("../models/Item");
const Order = require("../models/Order");
const Cart = require("../models/Cart");
const SwapRequest = require("../models/SwapRequest");
const transporter = require("../utils/mailer");
const razorpayService = require("../services/razorpayService");
const { validateEnv } = require("../config/env");

let mongoServer;
const originalSendMail = transporter.sendMail;
const originalCreateOrder = razorpayService.createRazorpayOrder;
const originalCreateRefund = razorpayService.createRazorpayRefund;
const sentEmails = [];

test.before(async () => {
  process.env.NODE_ENV = "test";
  delete process.env.REDIS_URL;
  process.env.JWT_SECRET = "e2e-jwt-secret-key";
  process.env.EMAIL_USER = "noreply@rewear.test";
  process.env.EMAIL_PASS = "test-pass";
  process.env.RAZORPAY_KEY_ID = "rzp_test_key";
  process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret";
  process.env.RAZORPAY_WEBHOOK_SECRET = "rzp_webhook_secret";

  transporter.sendMail = async (opts) => {
    sentEmails.push(opts);
    return { messageId: `msg_${sentEmails.length}` };
  };

  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([
    User.syncIndexes(),
    Item.syncIndexes(),
    Order.syncIndexes(),
    Cart.syncIndexes(),
    SwapRequest.syncIndexes(),
  ]);
});

test.after(async () => {
  transporter.sendMail = originalSendMail;
  razorpayService.createRazorpayOrder = originalCreateOrder;
  razorpayService.createRazorpayRefund = originalCreateRefund;
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

test("env validator enforces production config and server attaches X-Request-Id", async () => {
  assert.throws(() => validateEnv({ NODE_ENV: "production" }), /MONGO_URI/);
  assert.throws(
    () => validateEnv({ NODE_ENV: "production", MONGO_URI: "x", JWT_SECRET: "y" }),
    /FRONTEND_URL/
  );
  const valid = validateEnv({
    NODE_ENV: "production",
    MONGO_URI: "mongodb://localhost/rewear",
    JWT_SECRET: "secret",
    FRONTEND_URL: "https://rewear.example",
  });
  assert.equal(valid.ok, true);

  const res = await request(app).get("/api/health");
  assert.equal(res.statusCode, 200);
  assert.ok(res.headers["x-request-id"]);
  assert.equal(res.body.dbState, 1);
});

test("E2E real DB workflow: OTP auth, session revocation, stream ticket, moderation, checkout, webhook, refund, swaps, and messaging ACL", async () => {
  const strongPassword = "ReWear#User2026!";

  // 1. Register Seller via OTP flow
  const otpSellerRes = await request(app)
    .post("/api/auth/send-otp")
    .send({ email: "seller.e2e@example.com" });
  assert.equal(otpSellerRes.statusCode, 200);
  const sellerOtpMatch = sentEmails.at(-1).html.match(/>(\d{6})</);
  assert.ok(sellerOtpMatch);

  const regSellerRes = await request(app).post("/api/auth/register").send({
    name: "Seller E2E",
    email: "seller.e2e@example.com",
    password: strongPassword,
    otp: sellerOtpMatch[1],
  });
  assert.equal(regSellerRes.statusCode, 201);

  // Register Buyer and Admin directly cleanly via API + role promotion
  const otpBuyerRes = await request(app)
    .post("/api/auth/send-otp")
    .send({ email: "buyer.e2e@example.com" });
  assert.equal(otpBuyerRes.statusCode, 200);
  const buyerOtp = sentEmails.at(-1).html.match(/>(\d{6})</)[1];

  const regBuyerRes = await request(app).post("/api/auth/register").send({
    name: "Buyer E2E",
    email: "buyer.e2e@example.com",
    password: strongPassword,
    otp: buyerOtp,
  });
  assert.equal(regBuyerRes.statusCode, 201);

  const sellerLogin = await request(app).post("/api/auth/login").send({
    email: "seller.e2e@example.com",
    password: strongPassword,
  });
  assert.equal(sellerLogin.statusCode, 200);
  const sellerToken = sellerLogin.body.token;
  const sellerId = sellerLogin.body.user.id;

  const buyerLogin = await request(app).post("/api/auth/login").send({
    email: "buyer.e2e@example.com",
    password: strongPassword,
  });
  assert.equal(buyerLogin.statusCode, 200);
  let buyerToken = buyerLogin.body.token;
  const buyerId = buyerLogin.body.user.id;

  // Give buyer wallet balance & create admin user
  await User.updateOne({ _id: buyerId }, { $set: { points: 2500 } });
  const otpAdminRes = await request(app)
    .post("/api/auth/send-otp")
    .send({ email: "admin.e2e@example.com" });
  const adminOtp = sentEmails.at(-1).html.match(/>(\d{6})</)[1];
  await request(app).post("/api/auth/register").send({
    name: "Admin E2E",
    email: "admin.e2e@example.com",
    password: strongPassword,
    otp: adminOtp,
  });
  await User.updateOne({ email: "admin.e2e@example.com" }, { $set: { role: "admin" } });
  const adminLogin = await request(app).post("/api/auth/login").send({
    email: "admin.e2e@example.com",
    password: strongPassword,
  });
  const adminToken = adminLogin.body.token;

  // 2. Reject invalid multipart upload MIME type
  const badUploadRes = await request(app)
    .post("/api/items")
    .set("Authorization", `Bearer ${sellerToken}`)
    .field("title", "Not an image")
    .field("points", "900")
    .attach("images", Buffer.from("plain text"), {
      filename: "note.txt",
      contentType: "text/plain",
    });
  assert.equal(badUploadRes.statusCode, 400);

  // 3. Seed items in MongoDB, test unapproved visibility & re-moderation
  const coat = await Item.create({
    title: "Heritage Wool Trench",
    description: "Tailored trench coat",
    category: "Outerwear",
    size: "M",
    condition: "Like New",
    points: 1200,
    images: ["https://res.cloudinary.com/demo/image/upload/v1/trench.jpg"],
    imageUrl: "https://res.cloudinary.com/demo/image/upload/v1/trench.jpg",
    uploader: sellerId,
    isApproved: false,
    moderationStatus: "pending",
    status: "available",
  });

  // Guest cannot view unapproved item; owner can
  const guestViewPending = await request(app).get(`/api/items/${coat._id}`);
  assert.equal(guestViewPending.statusCode, 404);

  const ownerViewPending = await request(app)
    .get(`/api/items/${coat._id}`)
    .set("Authorization", `Bearer ${sellerToken}`);
  assert.equal(ownerViewPending.statusCode, 200);

  // Admin approves coat
  const approveRes = await request(app)
    .put(`/api/items/approve/${coat._id}`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ approve: true });
  assert.equal(approveRes.statusCode, 200);

  // External image injection blocked with 400
  const injectRes = await request(app)
    .put(`/api/items/${coat._id}`)
    .set("Authorization", `Bearer ${sellerToken}`)
    .send({ existingImages: JSON.stringify(["https://evil.example/pixel.png"]) });
  assert.equal(injectRes.statusCode, 400);

  // 4. Add to cart + Wallet checkout creates real Order + updates sustainability + seller credit
  const addCartRes = await request(app)
    .post(`/api/cart/${coat._id}`)
    .set("Authorization", `Bearer ${buyerToken}`);
  assert.equal(addCartRes.statusCode, 201);

  const checkoutRes = await request(app)
    .post("/api/orders/checkout")
    .set("Authorization", `Bearer ${buyerToken}`)
    .send({
      useWallet: true,
      shippingAddress: {
        fullName: "Buyer E2E",
        phone: "9876543210",
        line1: "42 Indiranagar",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560038",
      },
    });
  assert.equal(checkoutRes.statusCode, 201);
  assert.equal(checkoutRes.body.paid, true);
  const walletOrderId = checkoutRes.body.order._id;

  const myOrdersRes = await request(app)
    .get("/api/orders/my")
    .set("Authorization", `Bearer ${buyerToken}`);
  assert.equal(myOrdersRes.statusCode, 200);
  assert.equal(myOrdersRes.body.orders.length, 1);

  const impactRes = await request(app)
    .get("/api/sustainability/me")
    .set("Authorization", `Bearer ${buyerToken}`);
  assert.equal(impactRes.body.impact.itemsPurchased, 1);

  // Seller fulfills order, then Admin refunds it
  const shipRes = await request(app)
    .patch(`/api/orders/${walletOrderId}/status`)
    .set("Authorization", `Bearer ${sellerToken}`)
    .send({ orderStatus: "shipped" });
  assert.equal(shipRes.statusCode, 200);
  assert.equal(shipRes.body.order.orderStatus, "shipped");

  const refundRes = await request(app)
    .post(`/api/orders/${walletOrderId}/refund`)
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ reason: "Customer return" });
  assert.equal(refundRes.statusCode, 200);
  assert.equal(refundRes.body.order.paymentStatus, "refunded");

  const restockedCoat = await Item.findById(coat._id);
  assert.equal(restockedCoat.status, "available");

  // 5. Late Razorpay webhook auto-refunds expired failed order
  const lateOrder = await Order.create({
    buyer: buyerId,
    items: [
      {
        item: coat._id,
        seller: sellerId,
        title: coat.title,
        price: 1200,
        itemStatus: "cancelled",
      },
    ],
    shippingAddress: {
      fullName: "Buyer E2E",
      phone: "9876543210",
      line1: "42 Indiranagar",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560038",
    },
    subtotal: 1200,
    walletApplied: 0,
    amountDue: 1200,
    paymentMethod: "razorpay",
    paymentStatus: "failed",
    orderStatus: "cancelled",
    razorpayOrderId: "order_rzp_expired_e2e",
  });

  let autoRefundCalled = false;
  razorpayService.createRazorpayRefund = async ({ razorpayPaymentId }) => {
    autoRefundCalled = razorpayPaymentId === "pay_late_e2e";
    return { id: "rfnd_e2e_1" };
  };

  const webhookPayload = JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: "pay_late_e2e",
          order_id: "order_rzp_expired_e2e",
          amount: 120000,
        },
      },
    },
  });
  const whSig = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(webhookPayload)
    .digest("hex");

  const whRes = await request(app)
    .post("/api/orders/webhook")
    .set("Content-Type", "application/json")
    .set("x-razorpay-signature", whSig)
    .set("x-razorpay-event-id", "evt_e2e_late_1")
    .send(webhookPayload);
  assert.equal(whRes.statusCode, 200);
  assert.equal(autoRefundCalled, true);

  const updatedLateOrder = await Order.findById(lateOrder._id);
  assert.equal(updatedLateOrder.paymentStatus, "refunded");

  // Duplicate webhook idempotency
  const dupWhRes = await request(app)
    .post("/api/orders/webhook")
    .set("Content-Type", "application/json")
    .set("x-razorpay-signature", whSig)
    .set("x-razorpay-event-id", "evt_e2e_late_1")
    .send(webhookPayload);
  assert.equal(dupWhRes.statusCode, 200);
  assert.equal(dupWhRes.body.status, "duplicate_ignored");

  // 6. Clothing swap partial unique index & accept lock
  const buyerItem = await Item.create({
    title: "Selvedge Jeans",
    category: "Bottoms",
    points: 1100,
    imageUrl: "https://res.cloudinary.com/demo/jeans.jpg",
    images: ["https://res.cloudinary.com/demo/jeans.jpg"],
    uploader: buyerId,
    isApproved: true,
    moderationStatus: "approved",
    status: "available",
  });

  const swap1 = await request(app)
    .post("/api/swaps")
    .set("Authorization", `Bearer ${buyerToken}`)
    .send({ requestedItemId: coat._id.toString(), offeredItemId: buyerItem._id.toString() });
  assert.equal(swap1.statusCode, 201);

  const dupSwap = await request(app)
    .post("/api/swaps")
    .set("Authorization", `Bearer ${buyerToken}`)
    .send({ requestedItemId: coat._id.toString(), offeredItemId: buyerItem._id.toString() });
  assert.equal(dupSwap.statusCode, 409);

  const acceptSwap = await request(app)
    .patch(`/api/swaps/${swap1.body.swap._id}`)
    .set("Authorization", `Bearer ${sellerToken}`)
    .send({ action: "accept" });
  assert.equal(acceptSwap.statusCode, 200);

  // 7. Messaging aggregation + ACL isolation (admin cannot read buyer-seller thread)
  const msgRes = await request(app)
    .post("/api/messages")
    .set("Authorization", `Bearer ${buyerToken}`)
    .send({
      recipientId: sellerId,
      itemId: coat._id.toString(),
      text: "Hello, can you share shoulder width?",
    });
  assert.equal(msgRes.statusCode, 201);
  const threadKey = msgRes.body.threadKey;

  const sellerThreads = await request(app)
    .get("/api/messages/threads")
    .set("Authorization", `Bearer ${sellerToken}`);
  assert.equal(sellerThreads.statusCode, 200);
  assert.equal(sellerThreads.body.threads[0].unreadCount, 1);

  const thirdPartyRead = await request(app)
    .get(`/api/messages/thread/${encodeURIComponent(threadKey)}`)
    .set("Authorization", `Bearer ${adminToken}`);
  assert.equal(thirdPartyRead.statusCode, 200);
  assert.equal(thirdPartyRead.body.messages.length, 0);

  // 8. SSE stream ticket single-use & passwordChangedAt revocation
  const ticketRes = await request(app)
    .post("/api/notifications/stream-ticket")
    .set("Authorization", `Bearer ${buyerToken}`);
  assert.equal(ticketRes.statusCode, 200);
  const sseTicket = ticketRes.body.ticket;

  const queryJwtSse = await request(app).get(
    `/api/notifications/stream?token=${encodeURIComponent(buyerToken)}`
  );
  assert.equal(queryJwtSse.statusCode, 401);

  // Reset password via forgot-password OTP flow -> old buyerToken invalidated
  const fpRes = await request(app)
    .post("/api/auth/forgot-password/send-otp")
    .send({ email: "buyer.e2e@example.com" });
  assert.equal(fpRes.statusCode, 200);
  const fpOtp = sentEmails.at(-1).html.match(/>(\d{6})</)[1];

  const verifyFpRes = await request(app)
    .post("/api/auth/forgot-password/verify-otp")
    .send({ email: "buyer.e2e@example.com", otp: fpOtp });
  assert.equal(verifyFpRes.statusCode, 200);

  const resetRes = await request(app)
    .post("/api/auth/forgot-password/reset")
    .send({
      resetToken: verifyFpRes.body.resetToken,
      newPassword: "NewStrong#Password99",
    });
  assert.equal(resetRes.statusCode, 200);

  // Old buyerToken and old pre-reset stream ticket must both be rejected
  const oldJwtRes = await request(app)
    .get("/api/auth/user")
    .set("Authorization", `Bearer ${buyerToken}`);
  assert.equal(oldJwtRes.statusCode, 401);

  const staleTicketSse = await request(app).get(
    `/api/notifications/stream?ticket=${encodeURIComponent(sseTicket)}`
  );
  assert.equal(staleTicketSse.statusCode, 401);
});
