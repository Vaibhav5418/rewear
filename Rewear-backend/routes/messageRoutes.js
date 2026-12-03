const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const {
  getThreads,
  getThreadMessages,
  sendMessage,
} = require("../controllers/messageController");

const router = express.Router();

router.use(authMiddleware);

router.get("/threads", getThreads);
router.get("/thread/:threadKey", getThreadMessages);
router.post("/", sendMessage);

module.exports = router;
