const express = require("express");
const router = express.Router();
const {
  registerUser,
  loginUser,
  getUserInfo,
  sendOtp,
  forgotPasswordSendOtp,
  forgotPasswordVerifyOtp,
  resetPasswordWithOtp,
  changePassword,
} = require("../controllers/authController");
const authMiddleware = require("../middleware/authMiddleware");
const { createRateLimiter } = require("../middleware/rateLimitMiddleware");

const otpRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many OTP or reset attempts. Please try again in 15 minutes.",
});

const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: "Too many login attempts. Please wait 15 minutes.",
});

router.post("/register", otpRateLimiter, registerUser);
router.post("/login", loginRateLimiter, loginUser);
router.post("/send-otp", otpRateLimiter, sendOtp);
router.post("/forgot-password/send-otp", otpRateLimiter, forgotPasswordSendOtp);
router.post("/forgot-password/verify-otp", otpRateLimiter, forgotPasswordVerifyOtp);
router.post("/forgot-password/reset", otpRateLimiter, resetPasswordWithOtp);
router.post("/change-password", authMiddleware, changePassword);
router.get("/user", authMiddleware, getUserInfo);

module.exports = router;
