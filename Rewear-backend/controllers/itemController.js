const Item = require("../models/Item");
const User = require("../models/User");
const Wishlist = require("../models/Wishlist");
const Order = require("../models/Order");
const Cart = require("../models/Cart");
const transporter = require("../utils/mailer");
const { notifyUser } = require("../services/notificationService");
const { runInTransaction } = require("../utils/dbTransaction");
const {
  getCache,
  setCache,
  deleteCacheByPrefix,
} = require("../utils/cache");

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const extractUploadedImageUrls = (req) => {
  const uploadedFiles = [];
  if (req.file) uploadedFiles.push(req.file);
  if (Array.isArray(req.files)) uploadedFiles.push(...req.files);
  if (req.files && !Array.isArray(req.files)) {
    if (Array.isArray(req.files.image)) uploadedFiles.push(...req.files.image);
    if (Array.isArray(req.files.images)) uploadedFiles.push(...req.files.images);
  }
  return uploadedFiles.map((f) => f.path).filter(Boolean);
};

const parseTagsInput = (tags) => {
  if (typeof tags === "string" && tags.trim() !== "") {
    return tags
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);
  }
  if (Array.isArray(tags)) {
    return tags.map((tag) => String(tag).trim()).filter(Boolean);
  }
  return [];
};

const parseListParam = (val) =>
  String(val || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const buildCatalogQuery = (req) => {
  const query = { isApproved: true, status: "available" };
  const includeOwn = req.query.includeOwn === "true";

  if (!includeOwn && req.user?._id) {
    query.uploader = { $ne: req.user._id };
  }

  const { search, category, size, condition, gender, minPrice, maxPrice } = req.query;

  if (search && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), "i");
    query.$or = [
      { title: regex },
      { description: regex },
      { brand: regex },
      { category: regex },
      { type: regex },
      { tags: regex },
    ];
  }

  if (category && category.trim().toLowerCase() !== "all") {
    const cats = parseListParam(category).map((c) => new RegExp(`^${escapeRegex(c)}$`, "i"));
    if (cats.length > 0) query.category = { $in: cats };
  }

  if (size && size.trim()) {
    const sizes = parseListParam(size).map((s) => new RegExp(`^${escapeRegex(s)}$`, "i"));
    if (sizes.length > 0) query.size = { $in: sizes };
  }

  if (condition && condition.trim()) {
    const conditions = parseListParam(condition).map(
      (c) => new RegExp(`^${escapeRegex(c)}$`, "i")
    );
    if (conditions.length > 0) query.condition = { $in: conditions };
  }

  if (gender && gender.trim()) {
    query.gender = new RegExp(`^${escapeRegex(gender.trim())}$`, "i");
  }

  const minVal = minPrice !== undefined && minPrice !== "" ? Number(minPrice) : null;
  const maxVal = maxPrice !== undefined && maxPrice !== "" ? Number(maxPrice) : null;
  if (Number.isFinite(minVal) || Number.isFinite(maxVal)) {
    query.points = {};
    if (Number.isFinite(minVal) && minVal >= 0) query.points.$gte = minVal;
    if (Number.isFinite(maxVal) && maxVal >= 0) query.points.$lte = maxVal;
  }

  return query;
};

const getSortOption = (sortKey) => {
  switch (sortKey) {
    case "price_asc":
      return { points: 1, createdAt: -1 };
    case "price_desc":
      return { points: -1, createdAt: -1 };
    case "popular":
      return { viewsCount: -1, wishlistCount: -1, createdAt: -1 };
    case "newest":
    default:
      return { createdAt: -1 };
  }
};

// ✅ Add Item with Cloudinary single or multi-image upload
exports.addItem = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      type,
      brand,
      color,
      gender,
      material,
      measurements,
      size,
      condition,
      tags,
      points,
    } = req.body;

    if (!title || title.trim() === "") {
      return res.status(400).json({ message: "Title is required" });
    }

    if (!points || isNaN(points) || Number(points) <= 0) {
      return res.status(400).json({ message: "Valid price (Rs.) is required" });
    }

    if (!req.user || !req.user.id) {
      return res.status(401).json({ message: "User not authenticated" });
    }

    const imageUrls = extractUploadedImageUrls(req);
    if (imageUrls.length === 0) {
      return res.status(400).json({ message: "At least one image is required" });
    }

    const processedTags = parseTagsInput(tags);

    const newItem = new Item({
      title: title.trim(),
      description: description ? description.trim() : "",
      category: category ? category.trim() : "",
      type: type ? type.trim() : "",
      brand: brand ? brand.trim() : "",
      color: color ? color.trim() : "",
      gender: gender ? gender.trim() : "",
      material: material ? material.trim() : "",
      measurements: measurements ? measurements.trim() : "",
      size: size ? size.trim() : "",
      condition: condition ? condition.trim() : "",
      tags: processedTags,
      points: Number(points),
      uploader: req.user.id,
      imageUrl: imageUrls[0],
      images: imageUrls,
      isApproved: false,
      moderationStatus: "pending",
      status: "available",
    });

    const savedItem = await newItem.save();

    res.status(201).json({
      message: "Item added successfully and is pending approval",
      item: {
        id: savedItem._id,
        title: savedItem.title,
        points: savedItem.points,
        status: savedItem.status,
        isApproved: savedItem.isApproved,
        imageUrl: savedItem.imageUrl,
        images: savedItem.images,
      },
    });
  } catch (err) {
    console.error("Add item error:", err);

    if (err.name === "ValidationError") {
      const validationErrors = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({
        message: "Validation error",
        errors: validationErrors,
      });
    }

    if (err.name === "CastError") {
      return res.status(400).json({ message: "Invalid data format" });
    }

    res.status(500).json({ message: "Internal server error" });
  }
};

// ✅ Get approved & available items with search, filters, sorting, and optional server-side pagination
exports.getAllItems = async (req, res) => {
  try {
    const query = buildCatalogQuery(req);
    const sortOption = getSortOption(req.query.sort);
    const wantsPagination =
      req.query.page !== undefined ||
      req.query.limit !== undefined ||
      req.query.paginated === "true";

    if (!wantsPagination) {
      const items = await Item.find(query)
        .populate("uploader", "name")
        .sort(sortOption)
        .lean();
      return res.json(items);
    }

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(48, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      Item.find(query)
        .populate("uploader", "name")
        .sort(sortOption)
        .skip(skip)
        .limit(limit)
        .lean(),
      Item.countDocuments(query),
    ]);

    res.json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error("Fetch items error:", err);
    res.status(500).json({ message: "Failed to fetch items" });
  }
};

// ✅ Get trending items (cached for guest browsing)
exports.getTrendingItems = async (req, res) => {
  try {
    const limit = Math.min(20, Math.max(1, Number.parseInt(req.query.limit, 10) || 4));
    const isGuest = req.query.includeOwn !== "true" && !req.user?._id;
    const cacheKey = `catalog:trending:${limit}`;

    if (isGuest) {
      const cached = await getCache(cacheKey);
      if (cached) return res.json(cached);
    }

    const query = { isApproved: true, status: "available" };
    if (req.query.includeOwn !== "true" && req.user?._id) {
      query.uploader = { $ne: req.user._id };
    }

    const items = await Item.find(query)
      .populate("uploader", "name")
      .sort({ viewsCount: -1, wishlistCount: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    if (isGuest) {
      await setCache(cacheKey, items, 60);
    }

    res.json(items);
  } catch (err) {
    console.error("Fetch trending items error:", err);
    res.status(500).json({ message: "Failed to fetch trending items" });
  }
};

// ✅ Personalized recommendations (based on user's wishlist categories/tags or popular items)
exports.getRecommendations = async (req, res) => {
  try {
    const limit = Math.min(12, Math.max(1, Number.parseInt(req.query.limit, 10) || 4));
    const baseQuery = { isApproved: true, status: "available" };
    let preferredCategories = [];

    if (req.user?._id) {
      baseQuery.uploader = { $ne: req.user._id };
      const wishlist = await Wishlist.findOne({ user: req.user._id }).populate(
        "items",
        "category"
      );
      if (wishlist?.items?.length) {
        baseQuery._id = { $nin: wishlist.items.map((i) => i._id) };
        preferredCategories = [
          ...new Set(wishlist.items.map((i) => i.category).filter(Boolean)),
        ];
      }
    }

    let items = [];
    if (preferredCategories.length > 0) {
      items = await Item.find({
        ...baseQuery,
        category: { $in: preferredCategories },
      })
        .populate("uploader", "name")
        .sort({ wishlistCount: -1, viewsCount: -1, createdAt: -1 })
        .limit(limit);
    }

    if (items.length < limit) {
      const existingIds = items.map((i) => i._id);
      const fallbackQuery = { ...baseQuery };
      if (existingIds.length > 0) {
        fallbackQuery._id = {
          ...(fallbackQuery._id || {}),
          $nin: [...(fallbackQuery._id?.$nin || []), ...existingIds],
        };
      }
      const extra = await Item.find(fallbackQuery)
        .populate("uploader", "name")
        .sort({ wishlistCount: -1, viewsCount: -1, createdAt: -1 })
        .limit(limit - items.length);
      items = [...items, ...extra];
    }

    res.json(items);
  } catch (err) {
    console.error("Fetch recommendations error:", err);
    res.status(500).json({ message: "Failed to fetch recommendations" });
  }
};

// ✅ Get distinct catalog filter metadata (cached)
exports.getFilterMetadata = async (req, res) => {
  try {
    const cacheKey = "catalog:filters";
    const cached = await getCache(cacheKey);
    if (cached) return res.json(cached);

    const baseQuery = { isApproved: true, status: "available" };

    const [categories, sizes, conditions, priceStats] = await Promise.all([
      Item.distinct("category", baseQuery),
      Item.distinct("size", baseQuery),
      Item.distinct("condition", baseQuery),
      Item.aggregate([
        { $match: baseQuery },
        {
          $group: {
            _id: null,
            minPrice: { $min: "$points" },
            maxPrice: { $max: "$points" },
          },
        },
      ]),
    ]);

    const clean = (arr) => arr.map((v) => String(v || "").trim()).filter(Boolean).sort();

    const payload = {
      categories: clean(categories),
      sizes: clean(sizes),
      conditions: clean(conditions),
      priceRange: priceStats[0]
        ? { min: priceStats[0].minPrice || 0, max: priceStats[0].maxPrice || 0 }
        : { min: 0, max: 0 },
    };

    await setCache(cacheKey, payload, 120);
    res.json(payload);
  } catch (err) {
    console.error("Fetch filter metadata error:", err);
    res.status(500).json({ message: "Failed to fetch catalog filters" });
  }
};

// ✅ Get single item by ID (gates unapproved items, increments viewsCount, omits private seller email)
exports.getItemById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!OBJECT_ID_REGEX.test(id)) {
      return res.status(400).json({ message: "Invalid item ID format" });
    }

    const item = await Item.findById(id).populate("uploader", "name createdAt");

    if (!item) {
      return res.status(404).json({ message: "Item not found" });
    }

    const uploaderId = item.uploader?._id
      ? item.uploader._id.toString()
      : item.uploader?.toString();
    const viewerId = req.user?._id?.toString() || req.user?.id?.toString();
    const isOwner = Boolean(viewerId && uploaderId && viewerId === uploaderId);
    const isAdmin = req.user?.role === "admin";

    if ((!item.isApproved || item.moderationStatus === "rejected") && !isOwner && !isAdmin) {
      return res.status(404).json({ message: "Item not found" });
    }

    if (item.isApproved && item.status === "available" && !isOwner) {
      await Item.updateOne({ _id: item._id }, { $inc: { viewsCount: 1 } });
      item.viewsCount = (item.viewsCount || 0) + 1;
    }

    res.json(item);
  } catch (err) {
    console.error("Error fetching item by ID:", err);
    if (err.name === "CastError") {
      return res.status(400).json({ message: "Invalid item ID" });
    }
    res.status(500).json({ message: "Server error" });
  }
};

// ✅ Get related items for a product detail page
exports.getRelatedItems = async (req, res) => {
  try {
    const { id } = req.params;
    if (!OBJECT_ID_REGEX.test(id)) {
      return res.status(400).json({ message: "Invalid item ID format" });
    }

    const current = await Item.findById(id).select("category type");
    if (!current) {
      return res.status(404).json({ message: "Item not found" });
    }

    const query = {
      _id: { $ne: current._id },
      isApproved: true,
      status: "available",
    };

    if (req.user?._id) {
      query.uploader = { $ne: req.user._id };
    }

    const similarity = [];
    if (current.category) similarity.push({ category: current.category });
    if (current.type) similarity.push({ type: current.type });
    if (similarity.length > 0) {
      query.$or = similarity;
    }

    const related = await Item.find(query)
      .populate("uploader", "name")
      .sort({ createdAt: -1 })
      .limit(4);

    res.json(related);
  } catch (err) {
    console.error("Fetch related items error:", err);
    res.status(500).json({ message: "Failed to fetch related items" });
  }
};

// ✅ Get items uploaded by logged-in user
exports.getUserItems = async (req, res) => {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ message: "User not authenticated" });
    }

    const page = Math.max(1, Number.parseInt(req.query?.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query?.limit, 10) || 50));
    const skip = (page - 1) * limit;

    if (req.query?.paginated === "true") {
      const [items, total] = await Promise.all([
        Item.find({ uploader: req.user.id })
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit),
        Item.countDocuments({ uploader: req.user.id }),
      ]);
      return res.json({
        items,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      });
    }

    const items = await Item.find({ uploader: req.user.id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);
    res.json(items);
  } catch (err) {
    console.error("Fetch user's items error:", err);
    res.status(500).json({ message: "Failed to fetch your items" });
  }
};

// ✅ Update item (owner or admin)
exports.updateItem = async (req, res) => {
  try {
    const { id } = req.params;
    if (!OBJECT_ID_REGEX.test(id)) {
      return res.status(400).json({ message: "Invalid item ID format" });
    }

    const item = await Item.findById(id);
    if (!item) {
      return res.status(404).json({ message: "Item not found" });
    }

    const isOwner = item.uploader.toString() === req.user.id;
    const isAdmin = req.user.role === "admin";
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: "Not authorized to update this listing" });
    }

    if (["redeemed", "sold", "swapped", "reserved"].includes(item.status) && !isAdmin) {
      return res.status(400).json({ message: "Sold or reserved listings cannot be edited" });
    }

    const {
      title,
      description,
      category,
      type,
      brand,
      color,
      gender,
      material,
      measurements,
      size,
      condition,
      tags,
      points,
      status,
      existingImages,
    } = req.body;

    let hasContentChanges = false;

    if (title !== undefined) {
      const nextTitle = String(title).trim();
      if (!nextTitle) {
        return res.status(400).json({ message: "Title cannot be empty" });
      }
      if (nextTitle !== (item.title || "")) {
        hasContentChanges = true;
      }
      item.title = nextTitle;
    }

    if (points !== undefined) {
      const numericPrice = Number(points);
      if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
        return res.status(400).json({ message: "Valid price (Rs.) is required" });
      }
      if (numericPrice !== item.points) {
        hasContentChanges = true;
      }
      item.points = numericPrice;
    }

    const stringFields = {
      description,
      category,
      type,
      brand,
      color,
      gender,
      material,
      measurements,
      size,
      condition,
    };
    for (const [key, value] of Object.entries(stringFields)) {
      if (value !== undefined) {
        const nextVal = String(value).trim();
        if (nextVal !== (item[key] || "")) {
          hasContentChanges = true;
        }
        item[key] = nextVal;
      }
    }

    if (tags !== undefined) {
      const nextTags = parseTagsInput(tags);
      const prevTags = Array.isArray(item.tags) ? item.tags : [];
      if (JSON.stringify(nextTags) !== JSON.stringify(prevTags)) {
        hasContentChanges = true;
      }
      item.tags = nextTags;
    }

    if (status !== undefined) {
      const allowedSellerStatuses = ["available", "pending"];
      if (!isAdmin && !allowedSellerStatuses.includes(status)) {
        return res.status(400).json({ message: "Invalid availability status" });
      }
      item.status = status;
    }

    const previousImages =
      Array.isArray(item.images) && item.images.length > 0
        ? item.images.filter(Boolean)
        : item.imageUrl
        ? [item.imageUrl]
        : [];
    const previousImageSet = new Set(previousImages);

    const newUploads = extractUploadedImageUrls(req);
    let keptImages = null;
    if (existingImages !== undefined) {
      let parsed = null;
      if (Array.isArray(existingImages)) {
        parsed = existingImages;
      } else if (typeof existingImages === "string") {
        const trimmed = existingImages.trim();
        if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
          try {
            const jsonParsed = JSON.parse(trimmed);
            if (!Array.isArray(jsonParsed)) {
              return res.status(400).json({ message: "Invalid existingImages format" });
            }
            parsed = jsonParsed;
          } catch {
            return res.status(400).json({ message: "Invalid existingImages format" });
          }
        } else {
          parsed = trimmed ? [trimmed] : [];
        }
      } else {
        return res.status(400).json({ message: "Invalid existingImages format" });
      }

      const normalized = parsed
        .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
        .filter(Boolean);

      if (normalized.length !== parsed.filter((entry) => entry !== "" && entry != null).length) {
        return res.status(400).json({ message: "Invalid existing image reference" });
      }

      const hasForeignImage = normalized.some((url) => !previousImageSet.has(url));
      if (hasForeignImage) {
        return res.status(400).json({
          message: "Existing images must belong to this listing",
        });
      }

      keptImages = normalized;
    }

    if (keptImages !== null || newUploads.length > 0) {
      const base = keptImages !== null ? keptImages : previousImages;
      const merged = [...new Set([...base, ...newUploads])].slice(0, 5);
      if (merged.length === 0) {
        return res.status(400).json({ message: "At least one image is required" });
      }
      if (newUploads.length > 0 || JSON.stringify(merged) !== JSON.stringify(previousImages)) {
        hasContentChanges = true;
      }
      item.images = merged;
      item.imageUrl = merged[0];
    }

    if (hasContentChanges && !isAdmin) {
      item.isApproved = false;
      item.moderationStatus = "pending";
      item.rejectionReason = "";
    }

    const saved = await item.save();
    await deleteCacheByPrefix("catalog:");
    res.json({ message: "Listing updated successfully", item: saved });
  } catch (err) {
    console.error("Update item error:", err);
    res.status(500).json({ message: "Failed to update listing" });
  }
};

// ✅ Delete item (owner or admin)
exports.deleteItem = async (req, res) => {
  try {
    const { id } = req.params;
    if (!OBJECT_ID_REGEX.test(id)) {
      return res.status(400).json({ message: "Invalid item ID format" });
    }

    const item = await Item.findById(id);
    if (!item) {
      return res.status(404).json({ message: "Item not found" });
    }

    const isOwner = item.uploader.toString() === req.user.id;
    const isAdmin = req.user.role === "admin";
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: "Not authorized to delete this listing" });
    }

    if (["redeemed", "sold", "swapped", "reserved"].includes(item.status) && !isAdmin) {
      return res.status(400).json({ message: "Sold or reserved listings cannot be deleted" });
    }

    await Promise.all([
      Item.deleteOne({ _id: item._id }),
      Wishlist.updateMany({}, { $pull: { items: item._id } }),
    ]);
    await deleteCacheByPrefix("catalog:");

    res.json({ message: "Listing deleted successfully" });
  } catch (err) {
    console.error("Delete item error:", err);
    res.status(500).json({ message: "Failed to delete listing" });
  }
};

// ✅ Get unapproved items for admin
exports.getUnapprovedItems = async (req, res) => {
  try {
    const items = await Item.find({ isApproved: false, moderationStatus: { $ne: "rejected" } })
      .populate("uploader", "name email")
      .sort({ createdAt: -1 });
    res.json(items);
  } catch (err) {
    console.error("Fetch unapproved items error:", err);
    res.status(500).json({ message: "Failed to fetch unapproved items" });
  }
};

// ✅ Admin approve/reject item
exports.updateItemApproval = async (req, res) => {
  try {
    const { id } = req.params;
    const { approve, reason } = req.body;

    if (!id || !OBJECT_ID_REGEX.test(id)) {
      return res.status(400).json({ message: "Valid Item ID is required" });
    }

    const item = await Item.findById(id).populate("uploader", "name email");
    if (!item) {
      return res.status(404).json({ message: "Item not found" });
    }

    const approved = Boolean(approve);
    item.isApproved = approved;
    item.moderationStatus = approved ? "approved" : "rejected";
    if (!approved && reason) {
      item.rejectionReason = String(reason).trim();
    } else if (approved) {
      item.rejectionReason = undefined;
    }

    await item.save();
    await deleteCacheByPrefix("catalog:");

    if (item.uploader?._id) {
      notifyUser({
        userId: item.uploader._id,
        type: "moderation",
        title: approved
          ? `Listing approved: ${item.title}`
          : `Listing not approved: ${item.title}`,
        body: approved
          ? "Your piece is now live on the ReWear storefront."
          : item.rejectionReason || "Please review listing guidelines and resubmit.",
        link: approved ? `/item/${item._id}` : "/dashboard",
      });
    }

    if (item.uploader?.email && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      transporter
        .sendMail({
          from: `"Rewear Moderation" <${process.env.EMAIL_USER}>`,
          to: item.uploader.email,
          subject: approved
            ? `Approved: "${item.title}" is now live on ReWear`
            : `Listing update: "${item.title}" was not approved`,
          html: approved
            ? `<p>Hi ${item.uploader.name},</p><p>Your listing <strong>${item.title}</strong> has been approved and is now live on ReWear.</p>`
            : `<p>Hi ${item.uploader.name},</p><p>Your listing <strong>${item.title}</strong> was not approved.${item.rejectionReason ? ` Reason: ${item.rejectionReason}` : ""}</p>`,
        })
        .catch((mailErr) => console.error("Moderation email failed:", mailErr.message));
    }

    res.json({
      message: approved ? "Item approved successfully" : "Item rejected successfully",
      item: {
        id: item._id,
        title: item.title,
        isApproved: item.isApproved,
        moderationStatus: item.moderationStatus,
      },
    });
  } catch (err) {
    console.error("Approval error:", err);
    res.status(500).json({ message: "Failed to update item approval status" });
  }
};

// ✅ Atomic Wallet Purchase / Redeem Item (creates a unified Order record)
exports.handleSwapOrRedeem = async (req, res) => {
  try {
    const itemId = req.params.id;
    const userId = req.user?.id || req.user?._id?.toString();
    const { type, shippingAddress } = req.body;

    if (!userId) {
      return res.status(401).json({ message: "User not authenticated" });
    }

    if (!itemId || !OBJECT_ID_REGEX.test(itemId)) {
      return res.status(400).json({ message: "Valid Item ID is required" });
    }

    if (type !== "redeem") {
      return res.status(400).json({ message: "Only redeem operation is allowed" });
    }

    const existing = await Item.findById(itemId).select(
      "uploader status isApproved points title imageUrl images size"
    );
    if (!existing) {
      return res.status(404).json({ message: "Item not found" });
    }

    if (existing.status !== "available") {
      return res.status(400).json({ message: "Item not available" });
    }

    if (!existing.isApproved) {
      return res.status(400).json({ message: "Item not approved yet" });
    }

    if (existing.uploader.toString() === userId) {
      return res.status(400).json({ message: "You cannot purchase your own item" });
    }

    const redeemCost = existing.points || 0;
    const buyerProfile = await User.findById(userId).select("name location points");
    if (!buyerProfile) {
      return res.status(404).json({ message: "Buyer not found" });
    }
    if ((buyerProfile.points || 0) < redeemCost) {
      return res.status(400).json({
        message: `Insufficient wallet balance. You have Rs. ${buyerProfile.points || 0}, but need Rs. ${redeemCost}.`,
      });
    }

    const cleanAddress = {
      fullName: String(shippingAddress?.fullName || buyerProfile.name || "ReWear Member").trim(),
      phone: String(shippingAddress?.phone || "Not provided").trim(),
      line1: String(shippingAddress?.line1 || "Direct Wallet Purchase").trim(),
      line2: String(shippingAddress?.line2 || "").trim(),
      city: String(shippingAddress?.city || buyerProfile.location || "Not provided").trim(),
      state: String(shippingAddress?.state || "Not provided").trim(),
      postalCode: String(shippingAddress?.postalCode || "000000").trim(),
    };

    let buyerAfter = null;
    let lockedItem = null;
    let createdOrder = null;
    let sellerAfter = null;
    let txFailure = null;

    await runInTransaction(async (session) => {
      const sessionOpts = session ? { session } : {};
      buyerAfter = await User.findOneAndUpdate(
        { _id: userId, points: { $gte: redeemCost } },
        { $inc: { points: -redeemCost } },
        { new: true, ...sessionOpts }
      );
      if (!buyerAfter) {
        txFailure = { status: 400, message: "Insufficient wallet balance." };
        return;
      }

      lockedItem = await Item.findOneAndUpdate(
        { _id: itemId, status: "available", isApproved: true },
        { $set: { status: "sold" } },
        { new: true, ...sessionOpts }
      );
      if (!lockedItem) {
        if (!session) {
          await User.updateOne({ _id: userId }, { $inc: { points: redeemCost } });
        }
        txFailure = { status: 409, message: "Item was just purchased by another buyer" };
        if (session) {
          const err = new Error(txFailure.message);
          err.isTxAbort = true;
          throw err;
        }
        return;
      }

      const orderDoc = {
        buyer: userId,
        items: [
          {
            item: lockedItem._id,
            seller: lockedItem.uploader,
            title: lockedItem.title,
            price: redeemCost,
            imageUrl:
              (Array.isArray(lockedItem.images) && lockedItem.images[0]) ||
              lockedItem.imageUrl ||
              "",
            size: lockedItem.size || "",
            itemStatus: "confirmed",
          },
        ],
        shippingAddress: cleanAddress,
        subtotal: redeemCost,
        walletApplied: redeemCost,
        amountDue: 0,
        paymentMethod: "wallet",
        paymentStatus: "paid",
        orderStatus: "confirmed",
        paidAt: new Date(),
      };

      createdOrder = session
        ? (await Order.create([orderDoc], { session }))[0]
        : await Order.create(orderDoc);

      sellerAfter = await User.findByIdAndUpdate(
        lockedItem.uploader,
        { $inc: { points: redeemCost } },
        { new: true, ...sessionOpts }
      );

      await Cart.updateOne(
        { user: userId },
        { $pull: { items: { item: lockedItem._id } } },
        ...(session ? [{ session }] : [])
      );
    }).catch((err) => {
      if (err.isTxAbort) return;
      throw err;
    });

    if (txFailure) {
      return res.status(txFailure.status).json({ message: txFailure.message });
    }

    await deleteCacheByPrefix("catalog:");

    notifyUser({
      userId: lockedItem.uploader,
      type: "order",
      title: "You made a sale!",
      body: `Order #${createdOrder._id.toString().slice(-6)} confirmed. Rs. ${redeemCost} credited.`,
      link: "/orders",
    }).catch(() => {});

    if (sellerAfter && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      sendPurchaseEmailToSeller({
        sellerEmail: sellerAfter.email,
        sellerName: sellerAfter.name,
        buyerName: buyerAfter.name,
        itemTitle: lockedItem.title,
        points: redeemCost,
      }).catch((emailError) => console.error("Email sending failed:", emailError));
    }

    return res.status(200).json({
      message: "Item purchased successfully",
      order: createdOrder,
      pointsDeducted: redeemCost,
      buyerPointsRemaining: buyerAfter.points,
      sellerPointsTotal: sellerAfter?.points ?? 0,
    });
  } catch (err) {
    console.error("Redeem error:", err);
    res.status(500).json({ message: "Purchase failed" });
  }
};

const sendPurchaseEmailToSeller = async ({
  sellerEmail,
  sellerName,
  buyerName,
  itemTitle,
  points,
}) => {
  const mailOptions = {
    from: `"Rewear Team" <${process.env.EMAIL_USER}>`,
    to: sellerEmail,
    subject: `Your item "${itemTitle}" has been sold!`,
    html: `
      <h3>Hello ${sellerName},</h3>
      <p>Your item "<strong>${itemTitle}</strong>" has been purchased by <strong>${buyerName}</strong>.</p>
      <p>You have received <strong>Rs. ${points}</strong> in your account.</p>
      <br/>
      <p>Thank you for using Rewear!</p>
    `,
  };

  await transporter.sendMail(mailOptions);
};
