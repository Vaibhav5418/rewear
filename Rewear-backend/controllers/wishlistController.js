const Wishlist = require("../models/Wishlist");
const Item = require("../models/Item");

const isValidObjectId = (id) => /^[0-9a-fA-F]{24}$/.test(id);

exports.getWishlist = async (req, res) => {
  try {
    const wishlist = await Wishlist.findOne({ user: req.user._id }).populate({
      path: "items",
      match: { isApproved: true },
      populate: { path: "uploader", select: "name" },
    });

    const items = wishlist ? wishlist.items.filter(Boolean) : [];
    res.json({
      items,
      itemIds: items.map((item) => item._id.toString()),
    });
  } catch (err) {
    console.error("Fetch wishlist error:", err);
    res.status(500).json({ message: "Failed to fetch wishlist" });
  }
};

exports.toggleWishlistItem = async (req, res) => {
  try {
    const { itemId } = req.params;
    if (!isValidObjectId(itemId)) {
      return res.status(400).json({ message: "Invalid item ID format" });
    }

    const item = await Item.findById(itemId).select("_id isApproved uploader");
    if (!item || !item.isApproved) {
      return res.status(404).json({ message: "Item not found" });
    }

    // 1. Atomic pull if item is already saved
    const removed = await Wishlist.findOneAndUpdate(
      { user: req.user._id, items: item._id },
      { $pull: { items: item._id } },
      { new: true }
    );
    if (removed) {
      await Item.updateOne(
        { _id: item._id, wishlistCount: { $gt: 0 } },
        { $inc: { wishlistCount: -1 } }
      );
      return res.json({
        saved: false,
        itemIds: removed.items.map((id) => id.toString()),
      });
    }

    // 2. Ensure wishlist document exists safely under concurrent upserts
    try {
      await Wishlist.findOneAndUpdate(
        { user: req.user._id },
        { $setOnInsert: { user: req.user._id, items: [] } },
        { upsert: true, new: true }
      );
    } catch (upsertErr) {
      if (upsertErr?.code !== 11000) throw upsertErr;
    }

    // 3. Atomic add-if-absent so wishlistCount never double-increments
    const added = await Wishlist.findOneAndUpdate(
      { user: req.user._id, items: { $ne: item._id } },
      { $addToSet: { items: item._id } },
      { new: true }
    );

    if (added) {
      await Item.updateOne({ _id: item._id }, { $inc: { wishlistCount: 1 } });
      return res.json({
        saved: true,
        itemIds: added.items.map((id) => id.toString()),
      });
    }

    const current = await Wishlist.findOne({ user: req.user._id });
    return res.json({
      saved: true,
      itemIds: (current?.items || []).map((id) => id.toString()),
    });
  } catch (err) {
    console.error("Toggle wishlist error:", err);
    res.status(500).json({ message: "Failed to update wishlist" });
  }
};

exports.removeWishlistItem = async (req, res) => {
  try {
    const { itemId } = req.params;
    if (!isValidObjectId(itemId)) {
      return res.status(400).json({ message: "Invalid item ID format" });
    }

    const removed = await Wishlist.findOneAndUpdate(
      { user: req.user._id, items: itemId },
      { $pull: { items: itemId } },
      { new: true }
    );

    if (removed) {
      await Item.updateOne(
        { _id: itemId, wishlistCount: { $gt: 0 } },
        { $inc: { wishlistCount: -1 } }
      );
      return res.json({
        saved: false,
        itemIds: removed.items.map((id) => id.toString()),
      });
    }

    const current = await Wishlist.findOne({ user: req.user._id });
    res.json({
      saved: false,
      itemIds: (current?.items || []).map((id) => id.toString()),
    });
  } catch (err) {
    console.error("Remove wishlist error:", err);
    res.status(500).json({ message: "Failed to remove item from wishlist" });
  }
};
