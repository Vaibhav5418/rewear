const jwt = require("jsonwebtoken");
const Notification = require("../models/Notification");
const User = require("../models/User");
const { subscribe, unsubscribe } = require("../services/notificationService");

exports.getNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(30);

    const unreadCount = notifications.filter((n) => !n.isRead).length;
    res.json({ notifications, unreadCount });
  } catch (err) {
    console.error("Get notifications error:", err);
    res.status(500).json({ message: "Failed to load notifications" });
  }
};

exports.markAllNotificationsRead = async (req, res) => {
  try {
    await Notification.updateMany(
      { user: req.user._id, isRead: false },
      { $set: { isRead: true } }
    );
    res.json({ message: "Notifications marked as read" });
  } catch (err) {
    console.error("Mark notifications read error:", err);
    res.status(500).json({ message: "Failed to mark notifications read" });
  }
};

exports.streamNotifications = async (req, res) => {
  try {
    const token = req.query.token || (req.headers.authorization || "").split(" ")[1];
    if (!token || !process.env.JWT_SECRET) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("_id isSuspended");
    if (!user || user.isSuspended) {
      return res.status(401).json({ message: "Invalid user" });
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    subscribe(user._id, res);

    const heartbeat = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        clearInterval(heartbeat);
      }
    }, 25000);

    req.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe(user._id, res);
    });
  } catch {
    res.status(401).json({ message: "Invalid stream token" });
  }
};
