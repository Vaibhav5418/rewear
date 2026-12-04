const crypto = require("crypto");

exports.requestLogger = (req, res, next) => {
  const incomingId = req.headers["x-request-id"];
  const requestId =
    typeof incomingId === "string" && incomingId.trim()
      ? incomingId.trim().slice(0, 64)
      : crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    if (process.env.NODE_ENV === "test" || process.env.DISABLE_REQUEST_LOGS === "1") {
      return;
    }
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const entry = {
      level: res.statusCode >= 500 ? "error" : "info",
      requestId,
      method: req.method,
      path: req.originalUrl?.split("?")[0] || req.url,
      status: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
    };
    console.log(JSON.stringify(entry));
  });

  next();
};

