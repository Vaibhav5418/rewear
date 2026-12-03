const Cart = require("../models/Cart");
const Item = require("../models/Item");

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const formatCartResponse = (cartDoc) => {
  const rawEntries = cartDoc?.items || [];
  const validEntries = rawEntries.filter((entry) => Boolean(entry.item));
  const items = validEntries.map((entry) => entry.item);
  const availableItems = items.filter(
    (item) => item.isApproved && item.status === "available"
  );
  const subtotal = availableItems.reduce((sum, item) => sum + (item.points || 0), 0);

  return {
    items,
    availableCount: availableItems.length,
    subtotal,
    itemIds: items.map((item) => item._id.toString()),
  };
};

exports.getCart = async (req, res) => {
  try {
    const cart = await Cart.findOne({ user: req.user._id }).populate({
      path: "items.item",
      populate: { path: "uploader", select: "name" },
    });

    res.json(formatCartResponse(cart));
  } catch (err) {
    console.error("Get cart error:", err);
    res.status(500).json({ message: "Failed to fetch shopping bag" });
  }
};

exports.addToCart = async (req, res) => {
  try {
    const { itemId } = req.params;
    if (!OBJECT_ID_REGEX.test(itemId)) {
      return res.status(400).json({ message: "Invalid item ID format" });
    }

    const item = await Item.findById(itemId).select("uploader status isApproved title");
    if (!item || !item.isApproved) {
      return res.status(404).json({ message: "Item not found" });
    }

    if (item.uploader.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: "You cannot add your own listing to your bag" });
    }

    if (item.status !== "available") {
      return res.status(400).json({ message: "This piece is no longer available" });
    }

    let cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
      cart = await Cart.create({
        user: req.user._id,
        items: [{ item: item._id }],
      });
    } else {
      const alreadyInCart = cart.items.some(
        (entry) => entry.item.toString() === itemId
      );
      if (alreadyInCart) {
        return res.status(200).json({ message: "Already in your bag", alreadyAdded: true });
      }
      cart.items.push({ item: item._id });
      await cart.save();
    }

    const populated = await Cart.findById(cart._id).populate({
      path: "items.item",
      populate: { path: "uploader", select: "name" },
    });

    res.status(201).json({
      message: `Added "${item.title}" to your bag`,
      ...formatCartResponse(populated),
    });
  } catch (err) {
    console.error("Add to cart error:", err);
    res.status(500).json({ message: "Failed to add item to bag" });
  }
};

exports.removeFromCart = async (req, res) => {
  try {
    const { itemId } = req.params;
    if (!OBJECT_ID_REGEX.test(itemId)) {
      return res.status(400).json({ message: "Invalid item ID format" });
    }

    const cart = await Cart.findOneAndUpdate(
      { user: req.user._id },
      { $pull: { items: { item: itemId } } },
      { new: true }
    ).populate({
      path: "items.item",
      populate: { path: "uploader", select: "name" },
    });

    res.json({
      message: "Removed from bag",
      ...formatCartResponse(cart),
    });
  } catch (err) {
    console.error("Remove from cart error:", err);
    res.status(500).json({ message: "Failed to remove item from bag" });
  }
};

exports.clearCart = async (req, res) => {
  try {
    await Cart.updateOne({ user: req.user._id }, { $set: { items: [] } });
    res.json({ items: [], availableCount: 0, subtotal: 0, itemIds: [] });
  } catch (err) {
    console.error("Clear cart error:", err);
    res.status(500).json({ message: "Failed to clear bag" });
  }
};
