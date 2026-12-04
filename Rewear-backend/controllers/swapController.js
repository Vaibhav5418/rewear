const Cart = require("../models/Cart");
const Item = require("../models/Item");
const SwapRequest = require("../models/SwapRequest");
const User = require("../models/User");
const { notifyUser } = require("../services/notificationService");
const { deleteCacheByPrefix } = require("../utils/cache");
const { runInTransaction } = require("../utils/dbTransaction");

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const sessionOpts = (session, extra = {}) =>
  session ? { ...extra, session } : extra;

exports.createSwapRequest = async (req, res) => {
  try {
    const requesterId = req.user._id;
    const { requestedItemId, offeredItemId, message = "" } = req.body;

    if (
      !OBJECT_ID_REGEX.test(requestedItemId || "") ||
      !OBJECT_ID_REGEX.test(offeredItemId || "")
    ) {
      return res.status(400).json({ message: "Valid requested and offered item IDs are required" });
    }

    if (requestedItemId === offeredItemId) {
      return res.status(400).json({ message: "Cannot swap an item for itself" });
    }

    const [requestedItem, offeredItem] = await Promise.all([
      Item.findById(requestedItemId),
      Item.findById(offeredItemId),
    ]);

    if (!requestedItem || !requestedItem.isApproved || requestedItem.status !== "available") {
      return res.status(400).json({ message: "Requested item is not available for exchange" });
    }

    if (!offeredItem || !offeredItem.isApproved || offeredItem.status !== "available") {
      return res.status(400).json({ message: "Your offered item must be approved and available" });
    }

    if (offeredItem.uploader.toString() !== requesterId.toString()) {
      return res.status(403).json({ message: "You can only offer your own available listing" });
    }

    if (requestedItem.uploader.toString() === requesterId.toString()) {
      return res.status(400).json({ message: "You cannot propose a swap on your own listing" });
    }

    const ownerUser = await User.findById(requestedItem.uploader).select("isSuspended");
    if (!ownerUser || ownerUser.isSuspended) {
      return res.status(400).json({ message: "This seller account is currently unavailable for exchanges" });
    }

    const duplicate = await SwapRequest.findOne({
      status: "pending",
      $or: [
        {
          requester: requesterId,
          requestedItem: requestedItemId,
          offeredItem: offeredItemId,
        },
        {
          requester: requestedItem.uploader,
          requestedItem: offeredItemId,
          offeredItem: requestedItemId,
        },
      ],
    });

    if (duplicate) {
      return res.status(409).json({
        message: "A pending exchange proposal already exists between these pieces",
      });
    }

    const swap = await SwapRequest.create({
      requester: requesterId,
      owner: requestedItem.uploader,
      requestedItem: requestedItem._id,
      offeredItem: offeredItem._id,
      message: String(message).trim().slice(0, 500),
    });

    notifyUser({
      userId: requestedItem.uploader,
      type: "swap",
      title: `New clothing swap proposal from ${req.user.name}`,
      body: `Offered "${offeredItem.title}" for your "${requestedItem.title}"`,
      link: "/exchanges",
    });

    res.status(201).json({
      message: "Exchange proposal sent!",
      swap,
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({
        message: "You already have a pending swap proposal for these pieces",
      });
    }
    console.error("Create swap request error:", err);
    res.status(500).json({ message: "Failed to send swap proposal" });
  }
};

exports.getMySwaps = async (req, res) => {
  try {
    const userId = req.user._id;
    const [incoming, outgoing] = await Promise.all([
      SwapRequest.find({ owner: userId })
        .populate("requester", "name")
        .populate("requestedItem", "title imageUrl images points size status")
        .populate("offeredItem", "title imageUrl images points size status")
        .sort({ createdAt: -1 }),
      SwapRequest.find({ requester: userId })
        .populate("owner", "name")
        .populate("requestedItem", "title imageUrl images points size status")
        .populate("offeredItem", "title imageUrl images points size status")
        .sort({ createdAt: -1 }),
    ]);

    res.json({ incoming, outgoing });
  } catch (err) {
    console.error("Get swaps error:", err);
    res.status(500).json({ message: "Failed to load clothing exchanges" });
  }
};

exports.respondToSwap = async (req, res) => {
  try {
    const { id } = req.params;
    const { action } = req.body; // "accept" | "decline" | "cancel"
    const userId = req.user._id.toString();

    if (!OBJECT_ID_REGEX.test(id)) {
      return res.status(400).json({ message: "Invalid swap ID format" });
    }

    const swap = await SwapRequest.findById(id)
      .populate("requestedItem", "title")
      .populate("offeredItem", "title");
    if (!swap) {
      return res.status(404).json({ message: "Exchange proposal not found" });
    }

    if (swap.status !== "pending") {
      return res.status(400).json({ message: "This exchange proposal is already closed" });
    }

    if (action === "cancel") {
      if (swap.requester.toString() !== userId) {
        return res.status(403).json({ message: "Only the requester can cancel" });
      }
      swap.status = "cancelled";
      await swap.save();
      return res.json({ message: "Exchange proposal cancelled", swap });
    }

    if (swap.owner.toString() !== userId) {
      return res.status(403).json({ message: "Only the item owner can respond" });
    }

    if (action === "decline") {
      swap.status = "declined";
      await swap.save();
      notifyUser({
        userId: swap.requester,
        type: "swap",
        title: "Exchange proposal declined",
        body: `Your swap offer for "${swap.requestedItem?.title || "item"}" was declined.`,
        link: "/exchanges",
      });
      return res.json({ message: "Exchange proposal declined", swap });
    }

    if (action === "accept") {
      const requesterUser = await User.findById(swap.requester).select("isSuspended");
      if (!requesterUser || requesterUser.isSuspended) {
        return res.status(400).json({
          message: "This exchange cannot be completed because the requester account is unavailable.",
        });
      }

      const requestedId = swap.requestedItem._id || swap.requestedItem;
      const offeredId = swap.offeredItem._id || swap.offeredItem;

      let conflict = null;
      let lockedRequested = null;

      await runInTransaction(async (session) => {
        lockedRequested = await Item.findOneAndUpdate(
          { _id: requestedId, status: "available", isApproved: true },
          { $set: { status: "swapped" } },
          sessionOpts(session, { new: true })
        );
        if (!lockedRequested) {
          conflict = { status: 409, message: "Your item is no longer available" };
          return;
        }

        const lockedOffered = await Item.findOneAndUpdate(
          { _id: offeredId, status: "available", isApproved: true },
          { $set: { status: "swapped" } },
          sessionOpts(session, { new: true })
        );
        if (!lockedOffered) {
          if (!session) {
            await Item.updateOne({ _id: requestedId }, { $set: { status: "available" } });
          }
          conflict = { status: 409, message: "The offered item is no longer available" };
          if (session) {
            const abortErr = new Error(conflict.message);
            abortErr.isSwapConflict = true;
            throw abortErr;
          }
          return;
        }

        swap.status = "accepted";
        await swap.save(session ? { session } : undefined);

        await SwapRequest.updateMany(
          {
            _id: { $ne: swap._id },
            status: "pending",
            $or: [
              { requestedItem: { $in: [requestedId, offeredId] } },
              { offeredItem: { $in: [requestedId, offeredId] } },
            ],
          },
          { $set: { status: "declined" } },
          ...(session ? [{ session }] : [])
        );

        await Cart.updateMany(
          {},
          { $pull: { items: { item: { $in: [requestedId, offeredId] } } } },
          ...(session ? [{ session }] : [])
        );
      }).catch((txErr) => {
        if (txErr.isSwapConflict) return;
        throw txErr;
      });

      if (conflict) {
        return res.status(conflict.status).json({ message: conflict.message });
      }

      await deleteCacheByPrefix("catalog:");

      notifyUser({
        userId: swap.requester,
        type: "swap",
        title: "Clothing exchange accepted!",
        body: `Your swap for "${lockedRequested.title}" was accepted.`,
        link: "/exchanges",
      });

      return res.json({ message: "Clothing exchange accepted!", swap });
    }

    return res.status(400).json({ message: "Invalid action" });
  } catch (err) {
    console.error("Respond to swap error:", err);
    res.status(500).json({ message: "Failed to process exchange response" });
  }
};
