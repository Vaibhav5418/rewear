const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const {
  getWishlist,
  toggleWishlistItem,
  removeWishlistItem,
} = require("../controllers/wishlistController");

const router = express.Router();

router.get("/", authMiddleware, getWishlist);
router.post("/:itemId", authMiddleware, toggleWishlistItem);
router.delete("/:itemId", authMiddleware, removeWishlistItem);

module.exports = router;
