const mongoose = require("mongoose");

const itemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    category: { type: String, trim: true },
    type: { type: String, trim: true },
    brand: { type: String, trim: true },
    color: { type: String, trim: true },
    gender: { type: String, trim: true },
    material: { type: String, trim: true },
    measurements: { type: String, trim: true },
    size: { type: String, trim: true },
    condition: { type: String, trim: true },
    tags: [{ type: String, trim: true }],
    imageUrl: { type: String },
    images: [{ type: String }],
    uploader: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    points: {
      type: Number,
      required: true,
      min: 1,
    },
    status: {
      type: String,
      enum: ["available", "reserved", "swapped", "pending", "redeemed", "sold"],
      default: "available",
    },
    isApproved: {
      type: Boolean,
      default: false, // Admin must approve before showing on storefront
    },
    moderationStatus: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    rejectionReason: {
      type: String,
      trim: true,
    },
    viewsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    wishlistCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

itemSchema.index({ isApproved: 1, status: 1, createdAt: -1 });
itemSchema.index({ isApproved: 1, status: 1, category: 1, points: 1 });
itemSchema.index({ uploader: 1, createdAt: -1 });
itemSchema.index({
  title: "text",
  description: "text",
  brand: "text",
  category: "text",
  type: "text",
  tags: "text",
});

module.exports = mongoose.model("Item", itemSchema);
