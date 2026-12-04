const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const OtpToken = require("../models/OtpToken");
const transporter = require("../utils/mailer");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
const BCRYPT_ROUNDS = 12;

const normalizeEmail = (val) => String(val || "").trim().toLowerCase();

const validatePasswordStrength = (password) => {
  const pwd = String(password || "");
  if (pwd.length < 8) {
    return "Password must be at least 8 characters long.";
  }
  if (!/[A-Z]/.test(pwd) || !/[a-z]/.test(pwd) || !/\d/.test(pwd) || !/[^A-Za-z0-9]/.test(pwd)) {
    return "Password must include uppercase, lowercase, a number, and a special character.";
  }
  return null;
};

const getOtpSigningSecret = () => {
  const secret = process.env.OTP_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET or OTP_SECRET must be defined");
  }
  return secret;
};
exports.getOtpSigningSecret = getOtpSigningSecret;

const hashOtp = ({ email, purpose, otp }) =>
  crypto
    .createHmac("sha256", getOtpSigningSecret())
    .update(`${email}:${purpose}:${String(otp).trim()}`)
    .digest("hex");

const isOtpMatch = (storedHash, { email, purpose, otp }) => {
  const candidate = hashOtp({ email, purpose, otp });
  const a = Buffer.from(String(storedHash || ""), "utf8");
  const b = Buffer.from(candidate, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

const issueAndEmailOtp = async ({ email, purpose, subject, heading, description }) => {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    const err = new Error("Email service not configured. Please contact administrator.");
    err.statusCode = 500;
    throw err;
  }

  const existing = await OtpToken.findOne({ email, purpose });
  if (existing && existing.resendAvailableAt && existing.resendAvailableAt.getTime() > Date.now()) {
    const waitSec = Math.ceil((existing.resendAvailableAt.getTime() - Date.now()) / 1000);
    const err = new Error(`Please wait ${waitSec}s before requesting a new verification code.`);
    err.statusCode = 429;
    throw err;
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const now = Date.now();

  await OtpToken.findOneAndUpdate(
    { email, purpose },
    {
      $set: {
        otpHash: hashOtp({ email, purpose, otp }),
        attempts: 0,
        resendAvailableAt: new Date(now + RESEND_COOLDOWN_MS),
        expiresAt: new Date(now + OTP_TTL_MS),
      },
    },
    { upsert: true, new: true }
  );

  await transporter.sendMail({
    from: `"ReWear Security" <${process.env.EMAIL_USER}>`,
    to: email,
    subject,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 24px; color: #1C1E1C; background: #FAF8F5;">
        <h2 style="color: #1B4332; margin-bottom: 8px;">${heading}</h2>
        <p>${description}</p>
        <div style="margin: 20px 0; padding: 16px 24px; background: #FFFFFF; border: 1px solid #E5DFD5; border-radius: 12px; display: inline-block;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #1B4332;">${otp}</span>
        </div>
        <p style="font-size: 13px; color: #4A4E49;">This code expires in <strong>10 minutes</strong>. Never share it with anyone—ReWear support will never ask for it.</p>
      </div>
    `,
  });
};

const verifyStoredOtp = async ({ email, purpose, otp }) => {
  const record = await OtpToken.findOne({ email, purpose });
  if (!record || record.expiresAt.getTime() <= Date.now()) {
    if (record) await OtpToken.deleteOne({ _id: record._id });
    return { ok: false, status: 400, message: "Invalid or expired verification code." };
  }

  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    await OtpToken.deleteOne({ _id: record._id });
    return {
      ok: false,
      status: 429,
      message: "Too many failed verification attempts. Please request a new code.",
    };
  }

  if (!isOtpMatch(record.otpHash, { email, purpose, otp })) {
    const nextAttempts = record.attempts + 1;
    if (nextAttempts >= MAX_OTP_ATTEMPTS) {
      await OtpToken.deleteOne({ _id: record._id });
      return {
        ok: false,
        status: 429,
        message: "Too many failed verification attempts. Please request a new code.",
      };
    }

    await OtpToken.updateOne({ _id: record._id }, { $inc: { attempts: 1 } });
    return {
      ok: false,
      status: 400,
      message: `Invalid verification code (${MAX_OTP_ATTEMPTS - nextAttempts} attempts remaining).`,
    };
  }

  return { ok: true, record };
};

// ✅ Send OTP for registration
exports.sendOtp = async (req, res) => {
  const email = normalizeEmail(req.body?.email);

  if (!email || !EMAIL_REGEX.test(email)) {
    return res.status(400).json({ message: "Valid email address is required" });
  }

  try {
    const existingUser = await User.findOne({ email }).select("_id");
    if (existingUser) {
      return res.status(400).json({ message: "User already exists with this email" });
    }

    await issueAndEmailOtp({
      email,
      purpose: "register",
      subject: "Your OTP for ReWear Registration",
      heading: "Welcome to ReWear",
      description: "Use this 6-digit verification code to complete your account registration:",
    });

    res.json({ message: "OTP sent to email successfully" });
  } catch (err) {
    console.error("OTP send error:", err);

    if (err.statusCode) {
      return res.status(err.statusCode).json({ message: err.message });
    }
    if (err.code === "EAUTH") {
      return res.status(500).json({
        message: "Email authentication failed. Please check email configuration.",
      });
    }
    if (err.code === "ENOTFOUND") {
      return res.status(500).json({
        message: "Email service unavailable. Please try again later.",
      });
    }

    res.status(500).json({ message: "Failed to send OTP. Please try again." });
  }
};

// ✅ Register user after OTP verification
exports.registerUser = async (req, res) => {
  const name = String(req.body?.name || "").trim();
  const email = normalizeEmail(req.body?.email);
  const password = String(req.body?.password || "");
  const otp = String(req.body?.otp || "").trim();

  if (!name || !email || !password || !otp) {
    return res.status(400).json({ message: "All fields are required" });
  }

  if (!EMAIL_REGEX.test(email)) {
    return res.status(400).json({ message: "Valid email address is required" });
  }

  const strengthErr = validatePasswordStrength(password);
  if (strengthErr) {
    return res.status(400).json({ message: strengthErr });
  }

  try {
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: "User already exists" });
    }

    const check = await verifyStoredOtp({ email, purpose: "register", otp });
    if (!check.ok) {
      return res.status(check.status).json({ message: check.message });
    }

    const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const newUser = new User({
      name,
      email,
      password: hashedPassword,
      role: "user",
    });

    await newUser.save();
    await OtpToken.deleteOne({ _id: check.record._id });

    res.status(201).json({ message: "User registered successfully" });
  } catch (err) {
    console.error("Registration error:", err);
    res.status(500).json({ message: "Server error during registration" });
  }
};

// ✅ Login user with brute-force lockout protection
exports.loginUser = async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const password = String(req.body?.password || "");

  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required" });
  }

  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "Invalid credentials" });

    if (user.isSuspended) {
      return res.status(403).json({
        message: user.suspendedReason
          ? `Account suspended: ${user.suspendedReason}`
          : "Your account has been suspended by an administrator.",
      });
    }

    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      const waitMin = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
      return res.status(429).json({
        message: `Too many failed login attempts. Try again in ${waitMin} minute(s) or reset your password.`,
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const update = { failedLoginAttempts: nextAttempts };
      if (nextAttempts >= MAX_LOGIN_ATTEMPTS) {
        update.lockUntil = new Date(Date.now() + LOGIN_LOCK_MS);
      }
      await User.updateOne({ _id: user._id }, { $set: update });

      if (nextAttempts >= MAX_LOGIN_ATTEMPTS) {
        return res.status(429).json({
          message: "Account temporarily locked for 15 minutes due to repeated failed attempts.",
        });
      }
      return res.status(400).json({ message: "Invalid credentials" });
    }

    if (user.failedLoginAttempts > 0 || user.lockUntil) {
      await User.updateOne(
        { _id: user._id },
        { $set: { failedLoginAttempts: 0, lockUntil: null } }
      );
    }

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is not defined");
      return res.status(500).json({ message: "Server configuration error" });
    }

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
      expiresIn: "7d",
    });

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        points: user.points,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Server error during login" });
  }
};

// ✅ Step 1 of Forgot Password: Send OTP (anti-enumeration response)
exports.forgotPasswordSendOtp = async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!email || !EMAIL_REGEX.test(email)) {
    return res.status(400).json({ message: "Valid email address is required" });
  }

  const genericMessage =
    "If an account exists for that email, a 6-digit reset code has been sent.";

  try {
    const user = await User.findOne({ email }).select("_id isSuspended");
    if (!user || user.isSuspended) {
      return res.json({ message: genericMessage });
    }

    await issueAndEmailOtp({
      email,
      purpose: "reset_password",
      subject: "ReWear Password Reset Verification Code",
      heading: "Reset Your ReWear Password",
      description:
        "We received a request to reset your password. Enter this verification code to continue:",
    });

    return res.json({ message: genericMessage });
  } catch (err) {
    console.error("Forgot password OTP error:", err);
    if (err.statusCode === 429) {
      return res.status(429).json({ message: err.message });
    }
    if (err.statusCode === 500) {
      return res.status(500).json({ message: err.message });
    }
    res.status(500).json({ message: "Failed to process password reset request." });
  }
};

// ✅ Step 2 of Forgot Password: Verify OTP and issue scoped 10m reset token
exports.forgotPasswordVerifyOtp = async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const otp = String(req.body?.otp || "").trim();

  if (!email || !EMAIL_REGEX.test(email) || !otp) {
    return res.status(400).json({ message: "Email and verification code are required" });
  }

  try {
    const check = await verifyStoredOtp({ email, purpose: "reset_password", otp });
    if (!check.ok) {
      return res.status(check.status).json({ message: check.message });
    }

    await OtpToken.deleteOne({ _id: check.record._id });

    const resetToken = jwt.sign(
      {
        email,
        purpose: "password_reset",
        jti: crypto.randomUUID(),
      },
      getOtpSigningSecret(),
      { expiresIn: "10m" }
    );

    res.json({
      message: "Verification code confirmed.",
      resetToken,
    });
  } catch (err) {
    console.error("Verify reset OTP error:", err);
    res.status(500).json({ message: "Failed to verify code" });
  }
};

// ✅ Step 3 of Forgot Password: Reset password, invalidate old JWTs, and send alert
exports.resetPasswordWithOtp = async (req, res) => {
  const resetToken = req.body?.resetToken;
  const newPassword = String(req.body?.newPassword || "");

  const strengthErr = validatePasswordStrength(newPassword);
  if (strengthErr) {
    return res.status(400).json({ message: strengthErr });
  }

  try {
    let targetEmail = null;

    if (resetToken) {
      const signingSecret = getOtpSigningSecret();
      let decoded;
      try {
        decoded = jwt.verify(resetToken, signingSecret);
      } catch {
        return res.status(400).json({ message: "Reset session expired or invalid. Please restart." });
      }
      if (decoded.purpose !== "password_reset" || !decoded.email) {
        return res.status(400).json({ message: "Invalid password reset token." });
      }
      targetEmail = normalizeEmail(decoded.email);
    } else {
      // Optional direct email + otp fallback
      const email = normalizeEmail(req.body?.email);
      const otp = String(req.body?.otp || "").trim();
      if (!email || !otp) {
        return res.status(400).json({ message: "Reset token or email + OTP is required." });
      }
      const check = await verifyStoredOtp({ email, purpose: "reset_password", otp });
      if (!check.ok) {
        return res.status(check.status).json({ message: check.message });
      }
      await OtpToken.deleteOne({ _id: check.record._id });
      targetEmail = email;
    }

    const user = await User.findOne({ email: targetEmail });
    if (!user) {
      return res.status(404).json({ message: "Account not found" });
    }
    if (user.isSuspended) {
      return res.status(403).json({ message: "Suspended accounts cannot reset passwords." });
    }

    const sameAsOld = await bcrypt.compare(newPassword, user.password);
    if (sameAsOld) {
      return res.status(400).json({
        message: "New password must be different from your current password.",
      });
    }

    user.password = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    user.passwordChangedAt = new Date();
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    await OtpToken.deleteMany({ email: targetEmail, purpose: "reset_password" });

    if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      transporter
        .sendMail({
          from: `"ReWear Security" <${process.env.EMAIL_USER}>`,
          to: user.email,
          subject: "Your ReWear password was changed",
          html: `
            <div style="font-family: Arial, sans-serif; padding: 20px; color: #1C1E1C;">
              <h2 style="color: #1B4332;">Password Updated</h2>
              <p>Hi ${user.name},</p>
              <p>Your ReWear account password was just reset and all previous sessions have been signed out.</p>
              <p>If you did not perform this change, please contact support immediately.</p>
            </div>
          `,
        })
        .catch((mailErr) => console.error("Password change alert failed:", mailErr.message));
    }

    res.json({ message: "Password reset successfully. Please sign in with your new password." });
  } catch (err) {
    console.error("Reset password error:", err);
    res.status(500).json({ message: "Failed to reset password" });
  }
};

// ✅ Authenticated password change
exports.changePassword = async (req, res) => {
  const currentPassword = String(req.body?.currentPassword || "");
  const newPassword = String(req.body?.newPassword || "");

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ message: "Current and new password are required" });
  }

  const strengthErr = validatePasswordStrength(newPassword);
  if (strengthErr) {
    return res.status(400).json({ message: strengthErr });
  }

  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found" });

    const matches = await bcrypt.compare(currentPassword, user.password);
    if (!matches) {
      return res.status(400).json({ message: "Current password is incorrect" });
    }

    const sameAsOld = await bcrypt.compare(newPassword, user.password);
    if (sameAsOld) {
      return res.status(400).json({ message: "New password must differ from current password" });
    }

    user.password = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    user.passwordChangedAt = new Date();
    await user.save();

    res.json({ message: "Password updated successfully. Please sign in again." });
  } catch (err) {
    console.error("Change password error:", err);
    res.status(500).json({ message: "Failed to change password" });
  }
};

// ✅ Get logged-in user info
exports.getUserInfo = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({ user });
  } catch (err) {
    console.error("Fetch user info error:", err);
    res.status(500).json({ message: "Server error" });
  }
};
