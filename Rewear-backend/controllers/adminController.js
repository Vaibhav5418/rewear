const Item = require("../models/Item");
const Order = require("../models/Order");
const User = require("../models/User");
const { deleteCacheByPrefix } = require("../utils/cache");

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

exports.getAdminOverview = async (req, res) => {
  try {
    const [
      totalUsers,
      suspendedUsers,
      pendingItems,
      approvedItems,
      rejectedItems,
      soldItems,
      totalOrders,
      revenueStats,
    ] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ isSuspended: true }),
      Item.countDocuments({ isApproved: false, moderationStatus: { $ne: "rejected" } }),
      Item.countDocuments({ isApproved: true }),
      Item.countDocuments({ moderationStatus: "rejected" }),
      Item.countDocuments({ status: { $in: ["sold", "redeemed", "swapped"] } }),
      Order.countDocuments({ paymentStatus: "paid" }),
      Order.aggregate([
        { $match: { paymentStatus: "paid" } },
        { $group: { _id: null, totalRevenue: { $sum: "$subtotal" } } },
      ]),
    ]);

    res.json({
      metrics: {
        totalUsers,
        suspendedUsers,
        pendingItems,
        approvedItems,
        rejectedItems,
        soldItems,
        totalOrders,
        totalRevenue: revenueStats[0]?.totalRevenue || 0,
      },
    });
  } catch (err) {
    console.error("Admin overview error:", err);
    res.status(500).json({ message: "Failed to load admin overview" });
  }
};

exports.getAdminItems = async (req, res) => {
  try {
    const { moderation = "all", search = "" } = req.query;
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const query = {};
    if (moderation === "pending") {
      query.isApproved = false;
      query.moderationStatus = { $ne: "rejected" };
    } else if (moderation === "approved") {
      query.isApproved = true;
    } else if (moderation === "rejected") {
      query.moderationStatus = "rejected";
    }

    if (search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ title: regex }, { category: regex }, { brand: regex }];
    }

    const [items, total] = await Promise.all([
      Item.find(query)
        .populate("uploader", "name email")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Item.countDocuments(query),
    ]);

    res.json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error("Admin fetch items error:", err);
    res.status(500).json({ message: "Failed to fetch items" });
  }
};

exports.getAdminUsers = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query?.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query?.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const [users, total] = await Promise.all([
      User.find({})
        .select("-password")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments({}),
    ]);

    res.json({
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error("Admin fetch users error:", err);
    res.status(500).json({ message: "Failed to load users" });
  }
};

exports.updateUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isSuspended, reason = "" } = req.body;

    if (!OBJECT_ID_REGEX.test(id)) {
      return res.status(400).json({ message: "Invalid user ID format" });
    }

    if (id === req.user._id.toString()) {
      return res.status(400).json({ message: "You cannot suspend your own account" });
    }

    const target = await User.findById(id).select("-password");
    if (!target) {
      return res.status(404).json({ message: "User not found" });
    }

    if (target.role === "admin") {
      return res.status(400).json({ message: "Admin accounts cannot be suspended" });
    }

    target.isSuspended = Boolean(isSuspended);
    target.suspendedReason = target.isSuspended ? String(reason).trim().slice(0, 250) : "";
    await target.save();

    if (target.isSuspended) {
      await Item.updateMany(
        { uploader: target._id, status: "available" },
        { $set: { status: "pending" } }
      );
      await deleteCacheByPrefix("catalog:");
    }

    res.json({
      message: target.isSuspended ? "User account suspended" : "User account restored",
      user: target,
    });
  } catch (err) {
    console.error("Update user status error:", err);
    res.status(500).json({ message: "Failed to update user status" });
  }
};

exports.getAdminOrders = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query?.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query?.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const [orders, total] = await Promise.all([
      Order.find({})
        .populate("buyer", "name email")
        .populate("items.seller", "name email")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Order.countDocuments({}),
    ]);

    res.json({
      orders,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error("Admin fetch orders error:", err);
    res.status(500).json({ message: "Failed to load orders" });
  }
};
