const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const OtpToken = require("../models/OtpToken");
const transporter = require("../utils/mailer");
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const {
  sendOtp,
  loginUser,
  forgotPasswordSendOtp,
  forgotPasswordVerifyOtp,
  resetPasswordWithOtp,
} = require("../controllers/authController");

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

test("authMiddleware rejects missing Bearer header with 401", async () => {
  const res = createMockRes();
  let nextCalled = false;
  await authMiddleware({ headers: {} }, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.message, "No token provided");
});

test("authMiddleware blocks suspended users with 403", async () => {
  process.env.JWT_SECRET = "unit-test-secret";
  const token = jwt.sign({ id: "507f1f77bcf86cd799439011" }, process.env.JWT_SECRET);
  const originalFindById = User.findById;

  User.findById = () => ({
    select: async () => ({
      _id: "507f1f77bcf86cd799439011",
      role: "user",
      isSuspended: true,
      suspendedReason: "Counterfeit listing",
    }),
  });

  try {
    const res = createMockRes();
    let nextCalled = false;
    await authMiddleware({ headers: { authorization: `Bearer ${token}` } }, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
    assert.match(res.body.message, /Counterfeit listing/);
  } finally {
    User.findById = originalFindById;
  }
});

test("authMiddleware rejects JWT issued before passwordChangedAt", async () => {
  process.env.JWT_SECRET = "unit-test-secret";
  const issuedTenMinAgo = Math.floor((Date.now() - 10 * 60 * 1000) / 1000);
  const oldToken = jwt.sign(
    { id: "507f1f77bcf86cd799439011", iat: issuedTenMinAgo },
    process.env.JWT_SECRET
  );
  const originalFindById = User.findById;

  User.findById = () => ({
    select: async () => ({
      _id: "507f1f77bcf86cd799439011",
      role: "user",
      isSuspended: false,
      passwordChangedAt: new Date(Date.now() - 60 * 1000),
    }),
  });

  try {
    const res = createMockRes();
    let nextCalled = false;
    await authMiddleware({ headers: { authorization: `Bearer ${oldToken}` } }, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.match(res.body.message, /Session expired/i);
  } finally {
    User.findById = originalFindById;
  }
});

test("adminMiddleware rejects non-admin users with 403", () => {
  const res = createMockRes();
  let nextCalled = false;
  adminMiddleware({ user: { role: "user" } }, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
});

test("sendOtp normalizes email and rejects already-registered users", async () => {
  const originalFindOne = User.findOne;
  let capturedQuery = null;

  User.findOne = (query) => {
    capturedQuery = query;
    return { select: async () => ({ _id: "existing-id" }) };
  };

  try {
    const res = createMockRes();
    await sendOtp({ body: { email: "  User@Example.COM " } }, res);
    assert.equal(capturedQuery.email, "user@example.com");
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /already exists/i);
  } finally {
    User.findOne = originalFindOne;
  }
});

test("forgotPasswordSendOtp prevents user enumeration on unknown email", async () => {
  const originalFindOne = User.findOne;
  const originalSendMail = transporter.sendMail;
  let mailSent = false;

  User.findOne = () => ({ select: async () => null });
  transporter.sendMail = async () => {
    mailSent = true;
  };

  try {
    const res = createMockRes();
    await forgotPasswordSendOtp({ body: { email: "nobody@example.com" } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(mailSent, false);
    assert.match(res.body.message, /If an account exists/i);
  } finally {
    User.findOne = originalFindOne;
    transporter.sendMail = originalSendMail;
  }
});

test("forgotPasswordVerifyOtp enforces max 5 attempts and issues resetToken on valid OTP", async () => {
  process.env.JWT_SECRET = "unit-test-secret";
  const originalOtpFindOne = OtpToken.findOne;
  const originalOtpUpdateOne = OtpToken.updateOne;
  const originalOtpDeleteOne = OtpToken.deleteOne;

  const email = "member@example.com";
  const validOtp = "654321";
  const otpHash = crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(`${email}:reset_password:${validOtp}`)
    .digest("hex");

  let deleted = false;
  OtpToken.deleteOne = async () => {
    deleted = true;
  };
  OtpToken.updateOne = async () => {};

  try {
    // Case 1: 5th wrong attempt locks/deletes OTP and returns 429
    OtpToken.findOne = async () => ({
      _id: "tok1",
      email,
      purpose: "reset_password",
      otpHash,
      attempts: 4,
      expiresAt: new Date(Date.now() + 60000),
    });

    const badRes = createMockRes();
    await forgotPasswordVerifyOtp({ body: { email, otp: "000000" } }, badRes);
    assert.equal(badRes.statusCode, 429);
    assert.equal(deleted, true);

    // Case 2: Valid OTP issues scoped resetToken
    deleted = false;
    OtpToken.findOne = async () => ({
      _id: "tok2",
      email,
      purpose: "reset_password",
      otpHash,
      attempts: 0,
      expiresAt: new Date(Date.now() + 60000),
    });

    const goodRes = createMockRes();
    await forgotPasswordVerifyOtp({ body: { email, otp: validOtp } }, goodRes);
    assert.equal(goodRes.statusCode, 200);
    assert.equal(deleted, true);
    const decoded = jwt.verify(goodRes.body.resetToken, process.env.JWT_SECRET);
    assert.equal(decoded.purpose, "password_reset");
    assert.equal(decoded.email, email);
  } finally {
    OtpToken.findOne = originalOtpFindOne;
    OtpToken.updateOne = originalOtpUpdateOne;
    OtpToken.deleteOne = originalOtpDeleteOne;
  }
});

test("resetPasswordWithOtp rejects weak password and loginUser locks after 5 failures", async () => {
  const resWeak = createMockRes();
  await resetPasswordWithOtp(
    { body: { resetToken: "dummy", newPassword: "weak" } },
    resWeak
  );
  assert.equal(resWeak.statusCode, 400);
  assert.match(resWeak.body.message, /at least 8 characters/i);

  const originalFindOne = User.findOne;
  const originalUpdateOne = User.updateOne;
  const originalCompare = bcrypt.compare;
  let capturedLockUpdate = null;

  User.findOne = async () => ({
    _id: "u1",
    email: "member@example.com",
    password: "hash",
    failedLoginAttempts: 4,
    isSuspended: false,
  });
  User.updateOne = async (filter, update) => {
    capturedLockUpdate = update.$set;
  };
  bcrypt.compare = async () => false;

  try {
    const resLock = createMockRes();
    await loginUser(
      { body: { email: "member@example.com", password: "WrongPassword1!" } },
      resLock
    );
    assert.equal(resLock.statusCode, 429);
    assert.equal(capturedLockUpdate.failedLoginAttempts, 5);
    assert.ok(capturedLockUpdate.lockUntil instanceof Date);
  } finally {
    User.findOne = originalFindOne;
    User.updateOne = originalUpdateOne;
    bcrypt.compare = originalCompare;
  }
});
