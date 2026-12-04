const express = require("express");
const multer = require("multer");
const cloudinary = require("../config/cloudinary");
const {
  addItem,
  getAllItems,
  getTrendingItems,
  getRecommendations,
  getFilterMetadata,
  getItemById,
  getRelatedItems,
  getUnapprovedItems,
  updateItemApproval,
  getUserItems,
  updateItem,
  deleteItem,
  handleSwapOrRedeem,
} = require("../controllers/itemController");
const authMiddleware = require("../middleware/authMiddleware");
const optionalAuthMiddleware = require("../middleware/optionalAuthMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");

const router = express.Router();

// ✅ Cloudinary storage setup compatible with cloudinary v2 and multer v2
const storage = {
  _handleFile(req, file, cb) {
    let finished = false;
    const done = (err, info) => {
      if (finished) return;
      finished = true;
      cb(err, info);
    };

    const uploadOptions = {
      folder: "rewear-items",
      allowed_formats: ["jpg", "png", "jpeg"],
      public_id: `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9]/g, "_")}`,
      transformation: [
        { width: 800, height: 600, crop: "limit" },
        { quality: "auto:good" },
      ],
    };

    const uploadStream = cloudinary.uploader.upload_stream(uploadOptions, (err, result) => {
      if (err) return done(err);
      if (!result) return done(new Error("Cloudinary upload returned no result"));
      done(null, {
        path: result.secure_url,
        filename: result.public_id,
        size: result.bytes,
      });
    });

    uploadStream.on("error", done);
    file.stream.on("error", done);
    file.stream.pipe(uploadStream);
  },
  _removeFile(req, file, cb) {
    if (!file.filename) return cb(null);
    cloudinary.uploader.destroy(file.filename, { invalidate: true }, cb);
  },
};

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB per file
    files: 5,
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = ["image/jpeg", "image/jpg", "image/png"];
    if (!allowedMimes.includes(file.mimetype)) {
      const error = new Error("Invalid file type. Only JPEG, JPG, and PNG files are allowed.");
      error.code = "INVALID_FILE_TYPE";
      return cb(error, false);
    }

    if (file.size && file.size > 5 * 1024 * 1024) {
      const error = new Error("File too large. Maximum size is 5MB.");
      error.code = "FILE_TOO_LARGE";
      return cb(error, false);
    }

    cb(null, true);
  },
});

const handleMulterError = (error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ message: "File too large. Maximum size is 5MB." });
    }
    if (error.code === "LIMIT_FILE_COUNT") {
      return res.status(400).json({ message: "Too many files. Up to 5 images are allowed." });
    }
    if (error.code === "LIMIT_UNEXPECTED_FILE") {
      return res.status(400).json({
        message: 'Unexpected file field. Use "image" or "images".',
      });
    }
  }

  if (error.code === "INVALID_FILE_TYPE" || error.code === "FILE_TOO_LARGE") {
    return res.status(400).json({ message: error.message });
  }

  return res.status(400).json({ message: "File upload error: " + error.message });
};

const handleItemUpload = (req, res, next) => {
  upload.fields([
    { name: "image", maxCount: 1 },
    { name: "images", maxCount: 5 },
  ])(req, res, (err) => {
    if (err) return handleMulterError(err, req, res, next);
    next();
  });
};

// ✅ Create item (supports single "image" and/or multi "images")
router.post("/", authMiddleware, handleItemUpload, addItem);

// ✅ Public catalog & discovery routes (defined before /:id)
router.get("/", optionalAuthMiddleware, getAllItems);
router.get("/trending", optionalAuthMiddleware, getTrendingItems);
router.get("/recommendations", optionalAuthMiddleware, getRecommendations);
router.get("/filters", getFilterMetadata);
router.get("/user", authMiddleware, getUserItems);

// ✅ Admin moderation routes
router.get("/pending", authMiddleware, adminMiddleware, getUnapprovedItems);
router.put("/approve/:id", authMiddleware, adminMiddleware, updateItemApproval);

// ✅ Wallet purchase / redeem
router.post("/swap/:id", authMiddleware, handleSwapOrRedeem);

// ✅ Health check
router.get("/health/check", (req, res) => {
  res.json({
    status: "OK",
    timestamp: new Date().toISOString(),
    cloudinary: cloudinary.config().cloud_name ? "Connected" : "Not configured",
  });
});

// ✅ Single item, related items, update & delete
router.get("/:id/related", optionalAuthMiddleware, getRelatedItems);
router.get("/:id", optionalAuthMiddleware, getItemById);
router.put("/:id", authMiddleware, handleItemUpload, updateItem);
router.delete("/:id", authMiddleware, deleteItem);

module.exports = router;
