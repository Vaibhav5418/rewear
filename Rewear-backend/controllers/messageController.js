const mongoose = require("mongoose");
const Message = require("../models/Message");
const Item = require("../models/Item");
const User = require("../models/User");
const { notifyUser } = require("../services/notificationService");

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const toObjectIdIfValid = (val) =>
  typeof val === "string" && OBJECT_ID_REGEX.test(val)
    ? new mongoose.Types.ObjectId(val)
    : val;

const buildThreadKey = (userA, userB, itemId) => {
  const pair = [String(userA), String(userB)].sort().join(":");
  return itemId ? `${pair}:${String(itemId)}` : pair;
};

exports.getThreads = async (req, res) => {
  try {
    const rawUserId = req.user._id;
    const matchUserId = toObjectIdIfValid(rawUserId);
    const page = Math.max(1, Number.parseInt(req.query?.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query?.limit, 10) || 25));
    const skip = (page - 1) * limit;

    const aggregated = await Message.aggregate([
      { $match: { participants: matchUserId } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: "$threadKey",
          lastMessage: { $first: "$text" },
          lastAt: { $first: "$createdAt" },
          senderId: { $first: "$sender" },
          recipientId: { $first: "$recipient" },
          itemId: { $first: "$item" },
          unreadCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$recipient", matchUserId] },
                    { $eq: [{ $ifNull: ["$readAt", null] }, null] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
      { $sort: { lastAt: -1 } },
      {
        $facet: {
          metadata: [{ $count: "total" }],
          threads: [
            { $skip: skip },
            { $limit: limit },
            {
              $lookup: {
                from: "users",
                localField: "senderId",
                foreignField: "_id",
                as: "senderDocs",
              },
            },
            {
              $lookup: {
                from: "users",
                localField: "recipientId",
                foreignField: "_id",
                as: "recipientDocs",
              },
            },
            {
              $lookup: {
                from: "items",
                localField: "itemId",
                foreignField: "_id",
                as: "itemDocs",
              },
            },
          ],
        },
      },
    ]);

    const facetResult = aggregated?.[0] || {};
    const total = facetResult.metadata?.[0]?.total || 0;
    const rawThreads = facetResult.threads || [];

    const threads = rawThreads.map((entry) => {
      const senderDoc = entry.senderDocs?.[0];
      const recipientDoc = entry.recipientDocs?.[0];
      const itemDoc = entry.itemDocs?.[0];
      const sender = senderDoc ? { _id: senderDoc._id, name: senderDoc.name } : null;
      const recipient = recipientDoc
        ? { _id: recipientDoc._id, name: recipientDoc.name }
        : null;
      const peer =
        String(entry.senderId) === String(rawUserId) ? recipient : sender;

      return {
        threadKey: entry._id,
        peer,
        item: itemDoc
          ? {
              _id: itemDoc._id,
              title: itemDoc.title,
              imageUrl: itemDoc.imageUrl,
              images: itemDoc.images,
              points: itemDoc.points,
            }
          : null,
        lastMessage: entry.lastMessage,
        lastAt: entry.lastAt,
        unreadCount: entry.unreadCount || 0,
      };
    });

    res.json({
      threads,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error("Get threads error:", err);
    res.status(500).json({ message: "Failed to load inbox threads" });
  }
};

exports.getThreadMessages = async (req, res) => {
  try {
    const { threadKey } = req.params;
    const userId = req.user._id;

    const messages = await Message.find({
      threadKey,
      participants: userId,
    })
      .populate("sender", "name")
      .populate("recipient", "name")
      .populate("item", "title imageUrl images points")
      .sort({ createdAt: 1 });

    await Message.updateMany(
      { threadKey, recipient: userId, readAt: { $exists: false } },
      { $set: { readAt: new Date() } }
    );

    res.json({ messages });
  } catch (err) {
    console.error("Get thread messages error:", err);
    res.status(500).json({ message: "Failed to load conversation" });
  }
};

exports.sendMessage = async (req, res) => {
  try {
    const senderId = req.user._id;
    const { recipientId, itemId, text } = req.body;

    if (!recipientId || !OBJECT_ID_REGEX.test(recipientId)) {
      return res.status(400).json({ message: "Valid recipient ID is required" });
    }

    if (recipientId === senderId.toString()) {
      return res.status(400).json({ message: "You cannot message yourself" });
    }

    if (!text || !String(text).trim()) {
      return res.status(400).json({ message: "Message text cannot be empty" });
    }

    const recipient = await User.findById(recipientId).select("name isSuspended");
    if (!recipient) {
      return res.status(404).json({ message: "Recipient not found" });
    }
    if (recipient.isSuspended) {
      return res.status(403).json({
        message: "Cannot send messages to a suspended account",
      });
    }

    let validItemId = undefined;
    if (itemId && OBJECT_ID_REGEX.test(itemId)) {
      const itemExists = await Item.findById(itemId).select("_id");
      if (itemExists) validItemId = itemExists._id;
    }

    const threadKey = buildThreadKey(senderId, recipientId, validItemId);

    const created = await Message.create({
      threadKey,
      participants: [senderId, recipientId],
      item: validItemId,
      sender: senderId,
      recipient: recipientId,
      text: String(text).trim().slice(0, 1200),
    });

    const populated = await Message.findById(created._id)
      .populate("sender", "name")
      .populate("recipient", "name")
      .populate("item", "title imageUrl images points");

    notifyUser({
      userId: recipientId,
      type: "message",
      title: `New message from ${req.user.name}`,
      body: populated.text.slice(0, 80),
      link: `/messages?thread=${encodeURIComponent(threadKey)}`,
    });

    res.status(201).json({
      message: populated,
      threadKey,
    });
  } catch (err) {
    console.error("Send message error:", err);
    res.status(500).json({ message: "Failed to send message" });
  }
};
