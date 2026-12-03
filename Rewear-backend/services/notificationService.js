const Notification = require("../models/Notification");

const clientsByUser = new Map();

exports.subscribe = (userId, res) => {
  const key = String(userId);
  if (!clientsByUser.has(key)) {
    clientsByUser.set(key, new Set());
  }
  clientsByUser.get(key).add(res);
};

exports.unsubscribe = (userId, res) => {
  const key = String(userId);
  const set = clientsByUser.get(key);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) clientsByUser.delete(key);
};

exports.notifyUser = async ({ userId, type = "system", title, body = "", link = "" }) => {
  if (!userId || !title) return null;

  try {
    const doc = await Notification.create({
      user: userId,
      type,
      title,
      body,
      link,
    });

    const listeners = clientsByUser.get(String(userId));
    if (listeners && listeners.size > 0) {
      const payload = `event: notification\ndata: ${JSON.stringify(doc)}\n\n`;
      for (const res of listeners) {
        try {
          res.write(payload);
        } catch {
          listeners.delete(res);
        }
      }
    }

    return doc;
  } catch (err) {
    console.error("Create notification error:", err.message);
    return null;
  }
};
