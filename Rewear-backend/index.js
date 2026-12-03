const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const dotenv = require("dotenv");
const userRoutes = require("./routes/userRoutes");
const authRoutes = require("./routes/authRoutes");
const itemRoutes = require("./routes/itemRoutes");
const wishlistRoutes = require("./routes/wishlistRoutes");
const reviewRoutes = require("./routes/reviewRoutes");
const cartRoutes = require("./routes/cartRoutes");
const orderRoutes = require("./routes/orderRoutes");
const adminRoutes = require("./routes/adminRoutes");
const messageRoutes = require("./routes/messageRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const swapRoutes = require("./routes/swapRoutes");
const sustainabilityRoutes = require("./routes/sustainabilityRoutes");
const { handleRazorpayWebhook } = require("./controllers/orderController");
const { createRateLimiter } = require("./middleware/rateLimitMiddleware");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");
const openApiSpec = require("./docs/openapi");
const swaggerHtml = require("./docs/swaggerHtml");

dotenv.config();

const app = express();
app.set("trust proxy", 1);
const PORT = process.env.PORT || 5000;
const BASE_URL = process.env.BASE_URL;
const FRONTEND_URL = process.env.FRONTEND_URL;

// CORS: allowlist support (comma-separated env FRONTEND_URLS or single FRONTEND_URL)
const ALLOWED_ORIGINS = (process.env.FRONTEND_URLS || FRONTEND_URL || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

const isOriginAllowed = (origin) => {
  if (!origin) return true; // non-browser or same-origin
  if (ALLOWED_ORIGINS.length === 0) return true; // allow all if unset
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  // wildcard support: entries like https://*.vercel.app
  for (const pattern of ALLOWED_ORIGINS) {
    if (pattern.includes('*')) {
      const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp('^' + escapeRegex(pattern).replace('\\*', '.*') + '$');
      if (regex.test(origin)) return true;
    }
  }
  return false;
};

const corsOptions = {
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization']
};

app.use(cors(corsOptions));
// Handle CORS preflight without registering a wildcard path (Express 5 path-to-regexp fix)
app.use((req, res, next) => {
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});


// Security headers
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// Razorpay webhook requires exact raw body buffer before JSON parsing
app.post(
  "/api/orders/webhook",
  express.raw({ type: "application/json" }),
  handleRazorpayWebhook
);

// ✅ Middleware
app.use(express.json({ limit: "1mb" }));
app.use("/uploads", express.static("uploads")); // serves uploaded images

const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: "Too many authentication requests. Please wait a few minutes.",
});
const apiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 240,
});

// ✅ Routes
app.get("/", (req, res) => res.send("ReWear API running..."));
app.get("/api/docs.json", (req, res) => res.json(openApiSpec));
app.get("/api/docs", (req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(swaggerHtml);
});
app.get("/api/health", (req, res) =>
  res.json({
    status: "ok",
    uptimeSeconds: Math.round(process.uptime()),
    dbState: mongoose.connection.readyState,
  })
);
app.use("/api", apiRateLimiter);
app.use("/api/auth", authRateLimiter, authRoutes);
app.use("/api/items", itemRoutes);
app.use("/api/users", userRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/swaps", swapRoutes);
app.use("/api/sustainability", sustainabilityRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

if (require.main === module) {
  let server = null;

  mongoose
    .connect(process.env.MONGO_URI)
    .then(() => {
      const displayUrl = BASE_URL
        ? BASE_URL.replace("/api", "")
        : `http://localhost:${PORT}`;
      server = app.listen(PORT, () => console.log(`🚀 Server running at ${displayUrl}`));
    })
    .catch((err) => console.error("❌ MongoDB connection error:", err));

  const shutdown = async (signal) => {
    console.log(`${signal} received. Closing HTTP server and MongoDB connection...`);
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect().catch(() => {});
    process.exit(0);
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

module.exports = app;
