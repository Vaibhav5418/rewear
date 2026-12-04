const crypto = require("crypto");

const RAZORPAY_ORDERS_URL = "https://api.razorpay.com/v1/orders";

exports.isRazorpayConfigured = () =>
  Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

exports.createRazorpayOrder = async ({ amountPaise, receipt, notes = {} }) => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    const err = new Error(
      "Razorpay keys are not configured on the server (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET)."
    );
    err.statusCode = 503;
    throw err;
  }

  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const response = await fetch(RAZORPAY_ORDERS_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: "INR",
      receipt,
      notes,
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    const msg = data?.error?.description || "Failed to create Razorpay order";
    const err = new Error(msg);
    err.statusCode = response.status;
    throw err;
  }

  return data;
};

exports.verifyPaymentSignature = ({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
}) => {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(String(razorpaySignature), "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
};

exports.verifyWebhookSignature = (rawBodyBuffer, signatureHeader) => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret || !rawBodyBuffer || !signatureHeader) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBodyBuffer)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(String(signatureHeader), "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
};

exports.createRazorpayRefund = async ({
  razorpayPaymentId,
  amountPaise,
  notes = {},
}) => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    const err = new Error(
      "Razorpay keys are not configured on the server (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET)."
    );
    err.statusCode = 503;
    throw err;
  }

  if (!razorpayPaymentId) {
    const err = new Error("Razorpay payment ID is required for refund.");
    err.statusCode = 400;
    throw err;
  }

  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const bodyPayload = { notes };
  if (Number.isFinite(amountPaise) && amountPaise > 0) {
    bodyPayload.amount = Math.round(amountPaise);
  }

  const response = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}/refund`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(bodyPayload),
    }
  );

  const data = await response.json();
  if (!response.ok) {
    const msg = data?.error?.description || "Failed to process Razorpay refund";
    const err = new Error(msg);
    err.statusCode = response.status;
    throw err;
  }

  return data;
};
