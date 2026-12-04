const User = require("../models/User");
const Item = require("../models/Item");

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

exports.getPublicProfile = async (req, res) => {
  try {
    const { id } = req.params;
    if (!OBJECT_ID_REGEX.test(id)) {
      return res.status(400).json({ message: "Invalid seller ID format" });
    }

    const seller = await User.findById(id).select(
      "name bio location avatar ratingAvg ratingCount isSuspended createdAt"
    );
    if (!seller || seller.isSuspended) {
      return res.status(404).json({ message: "Seller not found" });
    }

    const [listings, soldCount] = await Promise.all([
      Item.find({ uploader: id, isApproved: true, status: "available" })
        .populate("uploader", "name")
        .sort({ createdAt: -1 }),
      Item.countDocuments({
        uploader: id,
        status: { $in: ["redeemed", "sold", "swapped"] },
      }),
    ]);

    res.json({
      seller,
      listings,
      stats: {
        activeCount: listings.length,
        soldCount,
      },
    });
  } catch (err) {
    console.error("Get public profile error:", err);
    res.status(500).json({ message: "Failed to load seller profile" });
  }
};

exports.updateMyProfile = async (req, res) => {
  try {
    const { name, bio, location, avatar } = req.body;
    const updates = {};

    if (typeof name === "string") {
      const trimmed = name.trim();
      if (trimmed.length < 2) {
        return res.status(400).json({ message: "Name must be at least 2 characters" });
      }
      updates.name = trimmed;
    }

    if (typeof bio === "string") {
      updates.bio = bio.trim().slice(0, 400);
    }

    if (typeof location === "string") {
      updates.location = location.trim().slice(0, 100);
    }

    if (typeof avatar === "string") {
      updates.avatar = avatar.trim();
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true, runValidators: true }
    ).select("-password");

    if (!updatedUser) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({
      message: "Profile updated successfully",
      user: updatedUser,
    });
  } catch (err) {
    console.error("Update profile error:", err);
    res.status(500).json({ message: "Failed to update profile" });
  }
};
