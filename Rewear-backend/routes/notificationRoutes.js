const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const {
  getNotifications,
  markAllNotificationsRead,
  createStreamTicket,
  streamNotifications,
} = require("../controllers/notificationController");

const router = express.Router();

router.post("/stream-ticket", authMiddleware, createStreamTicket);
router.get("/stream", streamNotifications);
router.get("/", authMiddleware, getNotifications);
router.patch("/read-all", authMiddleware, markAllNotificationsRead);

module.exports = router;
