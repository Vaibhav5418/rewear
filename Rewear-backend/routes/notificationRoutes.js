const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const {
  getNotifications,
  markAllNotificationsRead,
  streamNotifications,
} = require("../controllers/notificationController");

const router = express.Router();

router.get("/stream", streamNotifications);
router.get("/", authMiddleware, getNotifications);
router.patch("/read-all", authMiddleware, markAllNotificationsRead);

module.exports = router;
