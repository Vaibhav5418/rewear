const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");
const {
  getAdminOverview,
  getAdminItems,
  getAdminUsers,
  updateUserStatus,
  getAdminOrders,
} = require("../controllers/adminController");

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

router.get("/overview", getAdminOverview);
router.get("/items", getAdminItems);
router.get("/users", getAdminUsers);
router.patch("/users/:id/status", updateUserStatus);
router.get("/orders", getAdminOrders);

module.exports = router;
