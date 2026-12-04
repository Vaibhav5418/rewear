const createRateLimiter = ({ windowMs = 60 * 1000, max = 60, message = "Too many requests. Please try again shortly." } = {}) => {
  const hits = new Map();

  // Periodically prune expired buckets without keeping process alive
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (now > entry.resetAt) hits.delete(key);
    }
  }, Math.max(windowMs, 30000));
  cleanup.unref?.();

  return (req, res, next) => {
    const ip = req.ip || req.headers["x-forwarded-for"] || "unknown";
    const routePath = req.route?.path || "";
    const key = `${ip}:${req.baseUrl || ""}${routePath}`;
    const now = Date.now();

    let bucket = hits.get(key);
    if (!bucket || now > bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      hits.set(key, bucket);
    }

    bucket.count += 1;
    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(Math.max(0, max - bucket.count)));

    if (bucket.count > max) {
      return res.status(429).json({ message });
    }

    next();
  };
};

module.exports = { createRateLimiter };
