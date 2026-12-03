const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const {
  createSwapRequest,
  getMySwaps,
  respondToSwap,
} = require("../controllers/swapController");

const router = express.Router();

router.use(authMiddleware);

router.get("/my", getMySwaps);
router.post("/", createSwapRequest);
router.patch("/:id", respondToSwap);

module.exports = router;
