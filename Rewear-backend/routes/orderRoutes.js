const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const {
  createCheckoutOrder,
  verifyRazorpayPayment,
  cancelPendingOrder,
  getMyOrders,
  getMySales,
  updateOrderStatus,
  refundOrderByAdmin,
} = require("../controllers/orderController");

const router = express.Router();

router.post("/checkout", authMiddleware, createCheckoutOrder);
router.post("/verify-payment", authMiddleware, verifyRazorpayPayment);
router.post("/cancel-payment", authMiddleware, cancelPendingOrder);
router.get("/my", authMiddleware, getMyOrders);
router.get("/sales", authMiddleware, getMySales);
router.patch("/:id/status", authMiddleware, updateOrderStatus);
router.post("/:id/refund", authMiddleware, adminMiddleware, refundOrderByAdmin);

module.exports = router;
