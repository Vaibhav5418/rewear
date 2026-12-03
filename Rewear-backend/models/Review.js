const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
  {
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    reviewer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Item",
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    comment: {
      type: String,
      trim: true,
      maxlength: 600,
      default: "",
    },
  },
  { timestamps: true }
);

reviewSchema.index({ seller: 1, createdAt: -1 });
reviewSchema.index({ seller: 1, reviewer: 1 }, { unique: true });

module.exports = mongoose.model("Review", reviewSchema);
