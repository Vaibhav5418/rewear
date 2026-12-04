const path = require("path");
const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const User = require("../models/User");
const Item = require("../models/Item");
const Order = require("../models/Order");
const SwapRequest = require("../models/SwapRequest");
const Message = require("../models/Message");
const Notification = require("../models/Notification");
const Review = require("../models/Review");
const Wishlist = require("../models/Wishlist");
const Cart = require("../models/Cart");

const CURATED_ITEMS = [
  {
    title: "Double-Faced Ivory Cashmere Trench",
    description:
      "Unlined hand-finished cashmere-wool trench in warm ivory with horn buttons and storm flap. Graceful knee-length drape.",
    category: "Outerwear",
    type: "Trench Coat",
    brand: "Atelier Nord",
    color: "Warm Ivory",
    gender: "Women",
    material: "90% Virgin Wool, 10% Cashmere",
    measurements: "Chest 42 in · Length 45 in · Sleeve 24 in",
    size: "M",
    condition: "Like New",
    tags: ["cashmere", "trench", "ivory", "outerwear"],
    points: 4200,
    imageUrl: "/images/fallback-outerwear.jpg",
    status: "available",
    isApproved: true,
    moderationStatus: "approved",
    viewsCount: 118,
  },
  {
    title: "Boiled Merino Forest Overcoat",
    description:
      "Structured single-breasted overcoat in deep forest green boiled wool with welt pockets and concealed placket.",
    category: "Men",
    type: "Overcoat",
    brand: "Studio K",
    color: "Forest Green",
    gender: "Men",
    material: "100% Merino Wool",
    measurements: "Chest 44 in · Length 41 in · Shoulder 18.5 in",
    size: "L",
    condition: "Like New",
    tags: ["wool", "overcoat", "forest", "tailoring"],
    points: 3850,
    imageUrl: "/images/hero-men.jpg",
    status: "available",
    isApproved: true,
    moderationStatus: "approved",
    viewsCount: 94,
  },
  {
    title: "Unbleached Belgian Linen Blazer",
    description:
      "Relaxed single-button blazer tailored from heavyweight raw Belgian flax linen in natural oat.",
    category: "Women",
    type: "Blazer",
    brand: "Maren Studio",
    color: "Natural Oat",
    gender: "Women",
    material: "100% Belgian Linen",
    measurements: "Chest 39 in · Length 28.5 in",
    size: "S",
    condition: "New with Tags",
    tags: ["linen", "blazer", "tailored", "natural"],
    points: 2750,
    imageUrl: "/images/collection-women.jpg",
    status: "available",
    isApproved: true,
    moderationStatus: "approved",
    viewsCount: 83,
  },
  {
    title: "Pleated Charcoal Tropical Wool Trousers",
    description:
      "Wide-leg double-pleated trousers cut from breathable lightweight charcoal wool with extended waist tab.",
    category: "Bottoms",
    type: "Trousers",
    brand: "Norr Tailoring",
    color: "Charcoal",
    gender: "Men",
    material: "100% Combed Wool",
    measurements: "Waist 32 in · Inseam 31 in",
    size: "M (32)",
    condition: "Like New",
    tags: ["trousers", "pleated", "charcoal", "wool"],
    points: 2150,
    imageUrl: "/images/fallback-apparel.jpg",
    status: "available",
    isApproved: true,
    moderationStatus: "approved",
    viewsCount: 67,
  },
  {
    title: "Espresso Calfskin Architectural Tote",
    description:
      "Minimalist structured day tote crafted in vegetable-tanned espresso leather with suede interior pocket.",
    category: "Accessories",
    type: "Tote Bag",
    brand: "Casa Forma",
    color: "Espresso",
    gender: "Unisex",
    material: "Full-Grain Calfskin",
    measurements: "Width 15 in · Height 12 in · Depth 5.5 in",
    size: "One Size",
    condition: "Like New",
    tags: ["leather", "tote", "bag", "minimalist"],
    points: 3400,
    imageUrl: "/images/fallback-accessories.jpg",
    status: "available",
    isApproved: true,
    moderationStatus: "approved",
    viewsCount: 142,
  },
  {
    title: "Oatmeal Ribbed Cashmere Crewneck",
    description:
      "Medium-gauge 2-ply Scottish cashmere knit in soft oatmeal beige with saddle shoulders.",
    category: "Tops",
    type: "Knitwear",
    brand: "Loom Archive",
    color: "Oatmeal",
    gender: "Unisex",
    material: "100% Recycled Cashmere",
    measurements: "Chest 41 in · Length 26 in",
    size: "M",
    condition: "Good",
    tags: ["cashmere", "sweater", "knitwear", "beige"],
    points: 2450,
    imageUrl: "/images/fallback-apparel.jpg",
    status: "available",
    isApproved: true,
    moderationStatus: "approved",
    viewsCount: 75,
  },
  {
    title: "Camel Hair Colonnade Topcoat",
    description:
      "Tailored camel hair topcoat with notch lapels, horn buttons, and cupra lining. Clean condition throughout.",
    category: "Outerwear",
    type: "Topcoat",
    brand: "Studio K",
    color: "Camel",
    gender: "Men",
    material: "100% Camel Hair",
    measurements: "Chest 42 in · Length 40 in",
    size: "M",
    condition: "Like New",
    tags: ["camel", "coat", "menswear", "archive"],
    points: 4600,
    imageUrl: "/images/collection-men.jpg",
    status: "available",
    isApproved: true,
    moderationStatus: "approved",
    viewsCount: 109,
  },
  {
    title: "Draped Taupe Silk Column Dress",
    description:
      "Bias-cut mulberry silk maxi column dress with clean boat neckline and fluid hem.",
    category: "Dresses",
    type: "Column Dress",
    brand: "Maren Studio",
    color: "Taupe",
    gender: "Women",
    material: "100% Mulberry Silk",
    measurements: "Bust 36 in · Length 52 in",
    size: "S",
    condition: "Like New",
    tags: ["silk", "dress", "taupe", "evening"],
    points: 2950,
    imageUrl: "/images/hero-women.jpg",
    status: "available",
    isApproved: true,
    moderationStatus: "approved",
    viewsCount: 91,
  },
  {
    title: "Olive Cotton Poplin Mandarin Shirt",
    description:
      "Crisp organic cotton poplin shirt with concealed placket and mandarin collar.",
    category: "Tops",
    type: "Shirt",
    brand: "Norr Tailoring",
    color: "Muted Olive",
    gender: "Unisex",
    material: "100% Organic Cotton",
    measurements: "Chest 43 in · Length 29 in",
    size: "L",
    condition: "New with Tags",
    tags: ["cotton", "olive", "shirt", "minimal"],
    points: 1350,
    imageUrl: "/images/sustainability-fibers.jpg",
    status: "available",
    isApproved: true,
    moderationStatus: "approved",
    viewsCount: 54,
  },
  {
    title: "Hand-Lasted Obsidian Ankle Boots",
    description:
      "Minimalist square-toe leather ankle boots with stacked leather heel and stitched storm welt.",
    category: "Footwear",
    type: "Boots",
    brand: "Casa Forma",
    color: "Obsidian Black",
    gender: "Unisex",
    material: "Box Calf Leather",
    measurements: "EU 41 / UK 7",
    size: "UK 7",
    condition: "Good",
    tags: ["boots", "footwear", "leather", "minimalist"],
    points: 3100,
    imageUrl: "/images/fallback-accessories.jpg",
    status: "available",
    isApproved: true,
    moderationStatus: "approved",
    viewsCount: 63,
  },
  // Pending moderation items (appear in AdminPanel Moderation tab)
  {
    title: "Herringbone Tweed Studio Jacket",
    description:
      "Boxy cropped wool herringbone jacket awaiting curator approval before storefront release.",
    category: "Outerwear",
    type: "Jacket",
    brand: "Loom Archive",
    color: "Stone Herringbone",
    gender: "Women",
    material: "100% Highland Wool",
    measurements: "Chest 40 in · Length 23 in",
    size: "M",
    condition: "Like New",
    tags: ["tweed", "wool", "jacket"],
    points: 2890,
    imageUrl: "/images/fallback-outerwear.jpg",
    status: "available",
    isApproved: false,
    moderationStatus: "pending",
    viewsCount: 4,
  },
  {
    title: "Raw Selvedge Workwear Overshirt",
    description:
      "Heavyweight 12oz unwashed organic cotton overshirt submitted for moderation inspection.",
    category: "Men",
    type: "Overshirt",
    brand: "Studio K",
    color: "Deep Indigo",
    gender: "Men",
    material: "100% Organic Cotton",
    measurements: "Chest 44 in · Length 28.5 in",
    size: "L",
    condition: "New with Tags",
    tags: ["overshirt", "denim", "workwear"],
    points: 1850,
    imageUrl: "/images/fallback-apparel.jpg",
    status: "available",
    isApproved: false,
    moderationStatus: "pending",
    viewsCount: 2,
  },
  // Sold / Swapped archival pieces (backed by Orders & Swaps)
  {
    title: "Brushed Alpaca Long Cardigan",
    description:
      "Floor-grazing open-front alpaca knit cardigan in warm sand.",
    category: "Women",
    type: "Cardigan",
    brand: "Atelier Nord",
    color: "Sand",
    gender: "Women",
    material: "78% Alpaca, 22% Polyamide",
    size: "S",
    condition: "Like New",
    tags: ["alpaca", "cardigan", "sand"],
    points: 2250,
    imageUrl: "/images/fallback-apparel.jpg",
    status: "sold",
    isApproved: true,
    moderationStatus: "approved",
    viewsCount: 130,
  },
  {
    title: "Gabardine Belted Rain Trench",
    description:
      "Water-repellent organic cotton gabardine trench in dark olive.",
    category: "Outerwear",
    type: "Trench",
    brand: "Maren Studio",
    color: "Dark Olive",
    gender: "Unisex",
    material: "100% Organic Cotton Gabardine",
    size: "L",
    condition: "Good",
    tags: ["gabardine", "trench", "olive"],
    points: 3200,
    imageUrl: "/images/campaign-atelier.jpg",
    status: "sold",
    isApproved: true,
    moderationStatus: "approved",
    viewsCount: 155,
  },
  {
    title: "Stonewide Pleated Culottes",
    description:
      "High-waisted fluid linen-viscose culottes in warm limestone.",
    category: "Bottoms",
    type: "Culottes",
    brand: "Norr Tailoring",
    color: "Limestone",
    gender: "Women",
    material: "60% Linen, 40% Tencel",
    size: "M",
    condition: "Like New",
    tags: ["culottes", "linen", "stone"],
    points: 1650,
    imageUrl: "/images/collection-women.jpg",
    status: "swapped",
    isApproved: true,
    moderationStatus: "approved",
    viewsCount: 88,
  },
];

const USER_PROFILES_DEFAULTS = [
  {
    location: "Bengaluru, India",
    bio: "Curating architectural wool outerwear, Belgian linen, and timeless tonal wardrobe staples.",
  },
  {
    location: "Mumbai, India",
    bio: "Minimalist menswear collector focusing on Japanese denim, merino knitwear, and classic coats.",
  },
  {
    location: "New Delhi, India",
    bio: "Pre-loved luxury pieces preserved in cedar storage with verified measurements.",
  },
  {
    location: "Pune, India",
    bio: "Advocate for slow circular fashion — silk separates, cashmere knits, and natural textiles.",
  },
];

const buildThreadKey = (userA, userB, itemId) => {
  const pair = [String(userA), String(userB)]
    .sort((a, b) => a.localeCompare(b))
    .join(":");
  return itemId ? `${pair}:${String(itemId)}` : pair;
};

async function seedAll() {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is missing in Rewear-backend/.env");
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB.");

  const users = await User.find({ isSuspended: { $ne: true } })
    .select("_id name email role points bio location")
    .sort({ createdAt: 1 });

  if (users.length < 2) {
    throw new Error(
      `Need at least 2 existing active users to create relational dummy data (found ${users.length}).`
    );
  }

  console.log(`Using ${users.length} existing user(s):`);
  users.forEach((u, idx) => {
    console.log(`  [${idx + 1}] ${u.name} (${u._id}) · role=${u.role} · points=${u.points}`);
  });

  // 1. Gently enrich empty bio/location and starter wallet credits on existing users
  for (let i = 0; i < users.length; i++) {
    const u = users[i];
    const defaults = USER_PROFILES_DEFAULTS[i % USER_PROFILES_DEFAULTS.length];
    const updateFields = {};
    if (!u.bio) updateFields.bio = defaults.bio;
    if (!u.location) updateFields.location = defaults.location;
    if ((u.points || 0) < 500) updateFields.points = 1250 + i * 250;
    if (Object.keys(updateFields).length > 0) {
      await User.updateOne({ _id: u._id }, { $set: updateFields });
      Object.assign(u, updateFields);
    }
  }

  // 2. Backfill moderationStatus/gender on existing approved items without touching titles/prices
  await Item.updateMany(
    { isApproved: true, $or: [{ moderationStatus: { $exists: false } }, { moderationStatus: "pending" }] },
    { $set: { moderationStatus: "approved" } }
  );
  await Item.updateMany(
    { category: "Women", $or: [{ gender: { $exists: false } }, { gender: "" }] },
    { $set: { gender: "Women" } }
  );
  await Item.updateMany(
    { category: "Men", $or: [{ gender: { $exists: false } }, { gender: "" }] },
    { $set: { gender: "Men" } }
  );

  // 3. Seed 15 curated items across ALL existing users (including index 0 so first/admin user gets listings too)
  let itemsCreated = 0;
  for (let i = 0; i < CURATED_ITEMS.length; i++) {
    const tpl = CURATED_ITEMS[i];
    const owner = users[i % users.length];
    const exists = await Item.findOne({ title: tpl.title }).select("_id");
    if (!exists) {
      await Item.create({
        ...tpl,
        images: [tpl.imageUrl],
        uploader: owner._id,
      });
      itemsCreated++;
    }
  }

  const allItems = await Item.find({}).populate("uploader", "_id name").sort({ createdAt: 1 });
  const approvedAvailable = allItems.filter((i) => i.isApproved && i.status === "available");
  const soldItems = allItems.filter((i) => ["sold", "redeemed"].includes(i.status));
  const swappedItems = allItems.filter((i) => i.status === "swapped");

  // 4. Seed 12 Orders linking existing buyers & sellers
  let ordersCreated = 0;
  const orderPool = [...soldItems, ...approvedAvailable].filter((i) => i.uploader);
  const statuses = ["delivered", "delivered", "shipped", "confirmed"];
  const methods = ["wallet", "razorpay", "hybrid"];

  for (let idx = 0; idx < 12; idx++) {
    const seedOrderId = `order_seed_rewear_${String(idx + 1).padStart(2, "0")}`;
    const existingOrder = await Order.findOne({ razorpayOrderId: seedOrderId }).select("_id");
    if (existingOrder) continue;

    const item = orderPool[idx % orderPool.length];
    const sellerId = String(item.uploader._id || item.uploader);
    const eligibleBuyers = users.filter((u) => String(u._id) !== sellerId);
    const buyer = eligibleBuyers[idx % eligibleBuyers.length];

    const price = item.points || 1499;
    const method = methods[idx % methods.length];
    const walletApplied =
      method === "wallet" ? price : method === "hybrid" ? Math.min(500, Math.floor(price / 2)) : 0;
    const amountDue = Math.max(0, price - walletApplied);
    const oStatus = statuses[idx % statuses.length];
    const createdDate = new Date(Date.now() - (14 - idx) * 86400000);

    await Order.create({
      buyer: buyer._id,
      items: [
        {
          item: item._id,
          seller: sellerId,
          title: item.title,
          price,
          imageUrl: item.imageUrl || "",
          size: item.size || "M",
          itemStatus: oStatus,
        },
      ],
      shippingAddress: {
        fullName: buyer.name,
        phone: `+91 98${String(10000000 + idx * 13579).slice(0, 8)}`,
        line1: `${14 + idx}, Church Street Residences`,
        line2: "Atelier District",
        city: (buyer.location || "Bengaluru, India").split(",")[0].trim(),
        state: "Karnataka",
        postalCode: `5600${String(10 + idx).slice(0, 2)}`,
      },
      subtotal: price,
      walletApplied,
      amountDue,
      currency: "INR",
      paymentMethod: method,
      paymentStatus: "paid",
      orderStatus: oStatus,
      razorpayOrderId: seedOrderId,
      razorpayPaymentId: amountDue > 0 ? `pay_seed_rewear_${idx + 1}` : "",
      paidAt: createdDate,
      createdAt: createdDate,
      updatedAt: createdDate,
    });
    ordersCreated++;
  }

  // 5. Seed 12 SwapRequests across existing users (unique triplets)
  let swapsCreated = 0;
  const swapStatuses = [
    "pending",
    "pending",
    "pending",
    "pending",
    "pending",
    "pending",
    "accepted",
    "accepted",
    "accepted",
    "declined",
    "declined",
    "cancelled",
  ];
  const swapMessages = [
    "Would you consider trading for this tailored piece in similar unworn condition?",
    "Happy to arrange insured courier pickup this weekend if the measurements suit you.",
    "Both garments are 100% natural fibers—let me know if you need pit-to-pit measurements.",
    "Open to a straight 1-to-1 wardrobe swap whenever convenient.",
  ];

  // Build deterministic distinct pairs from different uploaders
  const itemsByUser = users.map((u) => ({
    user: u,
    owned: allItems.filter((it) => String(it.uploader?._id || it.uploader) === String(u._id)),
  }));

  const existingSwapsCount = await SwapRequest.countDocuments();
  if (existingSwapsCount < 12) {
    let attempts = 0;
    for (let uIdx = 0; uIdx < itemsByUser.length && swapsCreated < 12; uIdx++) {
      for (let oIdx = 0; oIdx < itemsByUser.length && swapsCreated < 12; oIdx++) {
        if (uIdx === oIdx) continue;
        const reqGroup = itemsByUser[uIdx];
        const ownGroup = itemsByUser[oIdx];
        if (!reqGroup.owned.length || !ownGroup.owned.length) continue;

        for (let slot = 0; slot < Math.min(2, reqGroup.owned.length, ownGroup.owned.length); slot++) {
          if (swapsCreated >= 12) break;
          const offeredItem = reqGroup.owned[(slot + attempts) % reqGroup.owned.length];
          const requestedItem =
            attempts < swappedItems.length && swappedItems[attempts]
              ? swappedItems[attempts]
              : ownGroup.owned[slot % ownGroup.owned.length];
          if (String(requestedItem.uploader?._id || requestedItem.uploader) === String(reqGroup.user._id)) {
            continue;
          }

          const duplicate = await SwapRequest.findOne({
            requester: reqGroup.user._id,
            requestedItem: requestedItem._id,
            offeredItem: offeredItem._id,
          }).select("_id");

          if (!duplicate) {
            await SwapRequest.create({
              requester: reqGroup.user._id,
              owner: requestedItem.uploader._id || requestedItem.uploader,
              requestedItem: requestedItem._id,
              offeredItem: offeredItem._id,
              message: swapMessages[swapsCreated % swapMessages.length],
              status: swapStatuses[swapsCreated % swapStatuses.length],
            });
            swapsCreated++;
          }
          attempts++;
        }
      }
    }
  }

  // 6. Seed 15 Messages across 5 realistic threads
  let messagesCreated = 0;
  const existingMsgCount = await Message.countDocuments();
  if (existingMsgCount < 15) {
    const threadTemplates = [
      {
        textPair: [
          "Hi! Could you share the shoulder width and sleeve length on this piece?",
          "Measured flat just now: shoulder 17.5 in, sleeve 24 in. Fits cleanly over knitwear.",
          "Thank you, that matches my tailoring measurements well — placing the order today.",
        ],
      },
      {
        textPair: [
          "Hello, is the fabric care tag still intact and are there any pulls in the weave?",
          "All original woven labels are intact, freshly steamed, zero pulls or pilling.",
          "Wonderful! Would you be open to a direct exchange or should I check out with wallet credit?",
        ],
      },
      {
        textPair: [
          "Hi! What courier timeline do you usually dispatch within?",
          "Orders confirmed before 4 PM ship next morning via insured BlueDart express.",
          "Appreciated — thank you for the quick response.",
        ],
      },
      {
        textPair: [
          "Does the coat hold its structured lapel shape unbuttoned?",
          "Yes, it uses double-faced wool felt so the collar and drape hold structure naturally.",
          "Perfect, saved to my shortlist!",
        ],
      },
      {
        textPair: [
          "Could you confirm whether the leather tote fits a 14-inch laptop?",
          "Yes, comfortably fits a 14-inch laptop upright with room for a pouch and notebook.",
          "Ideal for studio travel — thank you!",
        ],
      },
    ];

    for (let t = 0; t < threadTemplates.length; t++) {
      const refItem = approvedAvailable[t % approvedAvailable.length];
      if (!refItem) continue;
      const seller = users.find(
        (u) => String(u._id) === String(refItem.uploader?._id || refItem.uploader)
      ) || users[0];
      const buyer = users.find((u) => String(u._id) !== String(seller._id)) || users[1];
      const threadKey = buildThreadKey(buyer._id, seller._id, refItem._id);

      const texts = threadTemplates[t].textPair;
      for (let mIdx = 0; mIdx < texts.length; mIdx++) {
        const sender = mIdx % 2 === 0 ? buyer : seller;
        const recipient = mIdx % 2 === 0 ? seller : buyer;
        const ts = new Date(Date.now() - (20 - (t * 3 + mIdx)) * 3600000);
        await Message.create({
          threadKey,
          participants: [buyer._id, seller._id],
          item: refItem._id,
          sender: sender._id,
          recipient: recipient._id,
          text: texts[mIdx],
          readAt: mIdx === texts.length - 1 ? null : ts,
          createdAt: ts,
          updatedAt: ts,
        });
        messagesCreated++;
      }
    }
  }

  // 7. Seed 15 Notifications across all existing users
  let notificationsCreated = 0;
  const existingNotifCount = await Notification.countDocuments();
  if (existingNotifCount < 15) {
    const notifTemplates = [
      { type: "order", title: "Order confirmed", body: "Your curated piece is being prepared for dispatch.", link: "/orders" },
      { type: "swap", title: "New exchange proposal", body: "A community member proposed a 1-to-1 garment swap.", link: "/exchanges" },
      { type: "message", title: "New inquiry on listing", body: "A shopper asked about garment measurements.", link: "/messages" },
      { type: "moderation", title: "Curator review approved", body: "Your submitted piece is now live in the archive.", link: "/dashboard" },
      { type: "system", title: "Circular impact milestone", body: "Your wardrobe rotations have conserved over 2,700 L of water.", link: "/dashboard" },
    ];
    for (let n = 0; n < 15; n++) {
      const targetUser = users[n % users.length];
      const tpl = notifTemplates[n % notifTemplates.length];
      await Notification.create({
        user: targetUser._id,
        ...tpl,
        isRead: n % 3 === 0,
      });
      notificationsCreated++;
    }
  }

  // 8. Seed 12 unique (seller, reviewer) Reviews & sync User ratings
  let reviewsCreated = 0;
  const reviewComments = [
    "Immaculate packaging and garment matched measurements down to the half-inch.",
    "Thoughtful curation — linen drape and buttons are exactly as photographed.",
    "Swift dispatch and transparent fabric notes. Would happily buy or swap again.",
    "Timeless piece kept in pristine cedar-stored condition. Highly recommended closet.",
  ];
  for (let sIdx = 0; sIdx < users.length && reviewsCreated < 12; sIdx++) {
    for (let rIdx = 0; rIdx < users.length && reviewsCreated < 12; rIdx++) {
      if (sIdx === rIdx) continue;
      const seller = users[sIdx];
      const reviewer = users[rIdx];
      const exists = await Review.findOne({ seller: seller._id, reviewer: reviewer._id }).select("_id");
      if (!exists) {
        const sellerItems = allItems.filter(
          (i) => String(i.uploader?._id || i.uploader) === String(seller._id)
        );
        await Review.create({
          seller: seller._id,
          reviewer: reviewer._id,
          item: sellerItems[0]?._id,
          rating: (sIdx + rIdx) % 4 === 0 ? 4 : 5,
          comment: reviewComments[(sIdx + rIdx) % reviewComments.length],
        });
        reviewsCreated++;
      }
    }
  }

  for (const u of users) {
    const stats = await Review.aggregate([
      { $match: { seller: u._id } },
      { $group: { _id: "$seller", avg: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]);
    const ratingAvg = stats[0] ? Math.round(stats[0].avg * 10) / 10 : 0;
    const ratingCount = stats[0] ? stats[0].count : 0;
    await User.updateOne({ _id: u._id }, { $set: { ratingAvg, ratingCount } });
  }

  // 9. Seed Wishlists & Carts for every existing user (skipping user's own listings)
  let wishlistsUpdated = 0;
  let cartsUpdated = 0;
  for (let uIdx = 0; uIdx < users.length; uIdx++) {
    const u = users[uIdx];
    const othersItems = approvedAvailable.filter(
      (i) => String(i.uploader?._id || i.uploader) !== String(u._id)
    );
    if (othersItems.length === 0) continue;

    const wishSelection = othersItems.slice(0, 4).map((i) => i._id);
    await Wishlist.updateOne(
      { user: u._id },
      { $addToSet: { items: { $each: wishSelection } } },
      { upsert: true }
    );
    wishlistsUpdated++;

    const existingCart = await Cart.findOne({ user: u._id });
    if (!existingCart || existingCart.items.length === 0) {
      const cartSelection = othersItems.slice(uIdx % 2, (uIdx % 2) + 2).map((i) => ({
        item: i._id,
        addedAt: new Date(),
      }));
      await Cart.updateOne(
        { user: u._id },
        { $set: { items: cartSelection } },
        { upsert: true }
      );
      cartsUpdated++;
    }
  }

  // Recalculate Item.wishlistCount accurately from Wishlist collection
  const wishDocs = await Wishlist.find({}).select("items").lean();
  const countMap = new Map();
  for (const w of wishDocs) {
    for (const itemId of w.items || []) {
      const key = String(itemId);
      countMap.set(key, (countMap.get(key) || 0) + 1);
    }
  }
  for (const item of allItems) {
    const wc = countMap.get(String(item._id)) || 0;
    await Item.updateOne({ _id: item._id }, { $set: { wishlistCount: wc } });
  }

  // Final counts report
  const summary = {
    Users: await User.countDocuments(),
    Items: await Item.countDocuments(),
    Orders: await Order.countDocuments(),
    SwapRequests: await SwapRequest.countDocuments(),
    Messages: await Message.countDocuments(),
    Notifications: await Notification.countDocuments(),
    Reviews: await Review.countDocuments(),
    Wishlists: await Wishlist.countDocuments(),
    Carts: await Cart.countDocuments(),
    InsertedThisRun: {
      itemsCreated,
      ordersCreated,
      swapsCreated,
      messagesCreated,
      notificationsCreated,
      reviewsCreated,
      wishlistsUpdated,
      cartsUpdated,
    },
  };
  console.log("\nSeed complete:", JSON.stringify(summary, null, 2));
}

seedAll()
  .catch((err) => {
    console.error("Seed all failed:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
