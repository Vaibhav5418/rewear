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

    let wishlist = await Wishlist.findOne({ user: req.user._id });
    if (!wishlist) {
      wishlist = await Wishlist.create({ user: req.user._id, items: [item._id] });
      await Item.updateOne({ _id: item._id }, { $inc: { wishlistCount: 1 } });
      return res.json({
        saved: true,
        itemIds: wishlist.items.map((id) => id.toString()),
      });
    }

    const exists = wishlist.items.some((id) => id.toString() === itemId);
    if (exists) {
      wishlist.items = wishlist.items.filter((id) => id.toString() !== itemId);
      await wishlist.save();
      await Item.updateOne(
        { _id: item._id, wishlistCount: { $gt: 0 } },
        { $inc: { wishlistCount: -1 } }
      );
      return res.json({
        saved: false,
        itemIds: wishlist.items.map((id) => id.toString()),
      });
    }

    wishlist.items.push(item._id);
    await wishlist.save();
    await Item.updateOne({ _id: item._id }, { $inc: { wishlistCount: 1 } });
    return res.json({
      saved: true,
      itemIds: wishlist.items.map((id) => id.toString()),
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

    const wishlist = await Wishlist.findOne({ user: req.user._id });
    if (!wishlist) {
      return res.json({ saved: false, itemIds: [] });
    }

    const existed = wishlist.items.some((id) => id.toString() === itemId);
    if (existed) {
      wishlist.items = wishlist.items.filter((id) => id.toString() !== itemId);
      await wishlist.save();
      await Item.updateOne(
        { _id: itemId, wishlistCount: { $gt: 0 } },
        { $inc: { wishlistCount: -1 } }
      );
    }

    res.json({
      saved: false,
      itemIds: wishlist.items.map((id) => id.toString()),
    });
  } catch (err) {
    console.error("Remove wishlist error:", err);
    res.status(500).json({ message: "Failed to remove item from wishlist" });
  }
};
