const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const Notification = require("../models/Notification");
const User = require("../models/User");
const { subscribe, unsubscribe } = require("../services/notificationService");
const { setCache, consumeCache } = require("../utils/cache");

const STREAM_TICKET_TTL_SECONDS = 60;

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

exports.createStreamTicket = async (req, res) => {
  try {
    const ticket = crypto.randomBytes(24).toString("hex");
    await setCache(
      `sse_ticket:${ticket}`,
      { userId: String(req.user._id), issuedAt: Date.now() },
      STREAM_TICKET_TTL_SECONDS
    );
    res.json({ ticket, expiresInSeconds: STREAM_TICKET_TTL_SECONDS });
  } catch (err) {
    console.error("Create stream ticket error:", err);
    res.status(500).json({ message: "Failed to initialize notification stream" });
  }
};

exports.streamNotifications = async (req, res) => {
  try {
    const ticket = typeof req.query.ticket === "string" ? req.query.ticket.trim() : "";
    const authHeader = req.headers.authorization || req.headers.Authorization || "";
    const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.split(" ")[1] : "";

    let user = null;

    if (ticket) {
      const ticketData = await consumeCache(`sse_ticket:${ticket}`);
      if (!ticketData?.userId) {
        return res.status(401).json({ message: "Invalid or expired stream ticket" });
      }
      user = await User.findById(ticketData.userId).select("_id isSuspended passwordChangedAt");
      if (!user || user.isSuspended) {
        return res.status(401).json({ message: "Invalid user" });
      }
      if (
        user.passwordChangedAt &&
        ticketData.issuedAt < user.passwordChangedAt.getTime()
      ) {
        return res.status(401).json({
          message: "Session expired after password change. Please sign in again.",
        });
      }
    } else if (bearerToken && process.env.JWT_SECRET) {
      const decoded = jwt.verify(bearerToken, process.env.JWT_SECRET);
      user = await User.findById(decoded.id).select("_id isSuspended passwordChangedAt");
      if (!user || user.isSuspended) {
        return res.status(401).json({ message: "Invalid user" });
      }
      if (
        user.passwordChangedAt &&
        decoded.iat &&
        decoded.iat * 1000 < user.passwordChangedAt.getTime() - 1000
      ) {
        return res.status(401).json({
          message: "Session expired after password change. Please sign in again.",
        });
      }
    } else {
      return res.status(401).json({ message: "Authentication required" });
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
    heartbeat.unref?.();

    req.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe(user._id, res);
    });
  } catch {
    res.status(401).json({ message: "Invalid stream token" });
  }
};
