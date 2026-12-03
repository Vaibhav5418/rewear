const mongoose = require("mongoose");
const Review = require("../models/Review");
const User = require("../models/User");

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const recalculateSellerRating = async (sellerId) => {
  const stats = await Review.aggregate([
    { $match: { seller: new mongoose.Types.ObjectId(sellerId) } },
    {
      $group: {
        _id: "$seller",
        ratingAvg: { $avg: "$rating" },
        ratingCount: { $sum: 1 },
      },
    },
  ]);

  const ratingAvg = stats[0] ? Math.round(stats[0].ratingAvg * 10) / 10 : 0;
  const ratingCount = stats[0] ? stats[0].ratingCount : 0;

  await User.updateOne({ _id: sellerId }, { $set: { ratingAvg, ratingCount } });
  return { ratingAvg, ratingCount };
};

exports.getSellerReviews = async (req, res) => {
  try {
    const { sellerId } = req.params;
    if (!OBJECT_ID_REGEX.test(sellerId)) {
      return res.status(400).json({ message: "Invalid seller ID format" });
    }

    const reviews = await Review.find({ seller: sellerId })
      .populate("reviewer", "name avatar")
      .populate("item", "title")
      .sort({ createdAt: -1 });

    res.json({ reviews });
  } catch (err) {
    console.error("Get seller reviews error:", err);
    res.status(500).json({ message: "Failed to load reviews" });
  }
};

exports.upsertSellerReview = async (req, res) => {
  try {
    const { sellerId } = req.params;
    const { rating, comment, itemId } = req.body;

    if (!OBJECT_ID_REGEX.test(sellerId)) {
      return res.status(400).json({ message: "Invalid seller ID format" });
    }

    if (sellerId === req.user._id.toString()) {
      return res.status(400).json({ message: "You cannot review your own profile" });
    }

    const seller = await User.findById(sellerId).select("_id");
    if (!seller) {
      return res.status(404).json({ message: "Seller not found" });
    }

    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ message: "Rating must be an integer between 1 and 5" });
    }

    const cleanComment = typeof comment === "string" ? comment.trim().slice(0, 600) : "";

    const updateDoc = {
      rating: numericRating,
      comment: cleanComment,
    };
    if (itemId && OBJECT_ID_REGEX.test(itemId)) {
      updateDoc.item = itemId;
    }

    const review = await Review.findOneAndUpdate(
      { seller: sellerId, reviewer: req.user._id },
      { $set: updateDoc },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    )
      .populate("reviewer", "name avatar")
      .populate("item", "title");

    const summary = await recalculateSellerRating(sellerId);

    res.status(201).json({
      message: "Review saved",
      review,
      summary,
    });
  } catch (err) {
    console.error("Save seller review error:", err);
    res.status(500).json({ message: "Failed to save review" });
  }
};
