const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const {
  getSellerReviews,
  upsertSellerReview,
} = require("../controllers/reviewController");

const router = express.Router();

router.get("/seller/:sellerId", getSellerReviews);
router.post("/seller/:sellerId", authMiddleware, upsertSellerReview);

module.exports = router;
