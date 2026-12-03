const Message = require("../models/Message");
const Item = require("../models/Item");
const User = require("../models/User");
const { notifyUser } = require("../services/notificationService");

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const buildThreadKey = (userA, userB, itemId) => {
  const pair = [String(userA), String(userB)].sort().join(":");
  return itemId ? `${pair}:${String(itemId)}` : pair;
};

exports.getThreads = async (req, res) => {
  try {
    const userId = req.user._id;
    const messages = await Message.find({ participants: userId })
      .populate("sender", "name")
      .populate("recipient", "name")
      .populate("item", "title imageUrl images points")
      .sort({ createdAt: -1 });

    const threadMap = new Map();
    for (const msg of messages) {
      if (!threadMap.has(msg.threadKey)) {
        const other =
          msg.sender._id.toString() === userId.toString()
            ? msg.recipient
            : msg.sender;
        const unreadCount = messages.filter(
          (m) =>
            m.threadKey === msg.threadKey &&
            m.recipient._id.toString() === userId.toString() &&
            !m.readAt
        ).length;

        threadMap.set(msg.threadKey, {
          threadKey: msg.threadKey,
          peer: other,
          item: msg.item || null,
          lastMessage: msg.text,
          lastAt: msg.createdAt,
          unreadCount,
        });
      }
    }

    res.json({ threads: Array.from(threadMap.values()) });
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

    const recipient = await User.findById(recipientId).select("name");
    if (!recipient) {
      return res.status(404).json({ message: "Recipient not found" });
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
