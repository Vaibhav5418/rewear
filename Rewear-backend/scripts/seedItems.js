const path = require("path");
const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const User = require("../models/User");
const Item = require("../models/Item");

const DUMMY_ITEMS = [
  {
    title: "Vintage Levi's 501 Straight Denim",
    description:
      "Classic mid-wash 100% cotton straight-leg denim with subtle natural fade and intact button fly. Softened from gentle wear with zero structural flaws.",
    category: "Bottoms",
    type: "Jeans",
    size: "M (30x30)",
    condition: "Good",
    tags: ["denim", "vintage", "cotton", "unisex"],
    points: 1299,
    imageUrl:
      "https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=900&q=80",
  },
  {
    title: "Oversized Camel Wool Trench Coat",
    description:
      "Structured double-breasted wool-blend overcoat in warm camel. Fully lined with horn-style buttons and deep welt pockets.",
    category: "Outerwear",
    type: "Coat",
    size: "M",
    condition: "Like New",
    tags: ["outerwear", "wool", "camel", "minimalist"],
    points: 2499,
    imageUrl:
      "https://images.unsplash.com/photo-1539533018447-63fcce2678e3?auto=format&fit=crop&w=900&q=80",
  },
  {
    title: "Organic Linen Relaxed Shirt",
    description:
      "Breathable European flax linen button-down in oat cream. Effortless drape for warm-weather layering or tucked-in tailoring.",
    category: "Tops",
    type: "Shirt",
    size: "L",
    condition: "Like New",
    tags: ["linen", "organic", "minimal", "summer"],
    points: 899,
    imageUrl:
      "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=900&q=80",
  },
  {
    title: "Sage Pleated Midi Slip Dress",
    description:
      "Fluid satin-finish midi dress in muted sage green with delicate bias cut and adjustable straps. Ideal for evening or layered over a tee.",
    category: "Dresses",
    type: "Midi Dress",
    size: "S",
    condition: "New with Tags",
    tags: ["dress", "sage", "occasion", "satin"],
    points: 1499,
    imageUrl:
      "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=900&q=80",
  },
  {
    title: "Washed Olive Chore Jacket",
    description:
      "Heavyweight canvas utility jacket in washed olive green featuring three patch pockets and reinforced stitching.",
    category: "Men",
    type: "Jacket",
    size: "L",
    condition: "Good",
    tags: ["workwear", "olive", "canvas", "jacket"],
    points: 1599,
    imageUrl:
      "https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=900&q=80",
  },
  {
    title: "Chunky Cable-Knit Merino Sweater",
    description:
      "Cozy cream fisherman knit sweater crafted from ethically sourced merino wool. Ribbed collar, cuffs, and hem hold shape cleanly.",
    category: "Women",
    type: "Knitwear",
    size: "M",
    condition: "Like New",
    tags: ["knitwear", "merino", "cream", "winter"],
    points: 1399,
    imageUrl:
      "https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=900&q=80",
  },
  {
    title: "Minimalist Leather Chelsea Boots",
    description:
      "Smooth espresso-brown full-grain leather Chelsea boots with Goodyear-welted rubber soles and elastic side gussets. Lightly worn twice.",
    category: "Footwear",
    type: "Boots",
    size: "UK 8",
    condition: "Like New",
    tags: ["boots", "leather", "footwear", "classic"],
    points: 2199,
    imageUrl:
      "https://images.unsplash.com/photo-1638247025967-b4e38f787b76?auto=format&fit=crop&w=900&q=80",
  },
  {
    title: "Structured Cognac Crossbody Bag",
    description:
      "Vegetable-tanned leather saddle bag with brass hardware and adjustable shoulder strap. Clean cotton twill interior.",
    category: "Accessories",
    type: "Bag",
    size: "One Size",
    condition: "Good",
    tags: ["bag", "leather", "crossbody", "vintage"],
    points: 1199,
    imageUrl:
      "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=900&q=80",
  },
  {
    title: "Tailored Charcoal Wool Blazer",
    description:
      "Single-breasted relaxed blazer in charcoal melange. Crisp notch lapels and breathable cupro lining for office-to-weekend wear.",
    category: "Women",
    type: "Blazer",
    size: "M",
    condition: "Like New",
    tags: ["blazer", "tailoring", "charcoal", "workwear"],
    points: 1899,
    imageUrl:
      "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=900&q=80",
  },
  {
    title: "Selvedge Indigo Denim Jacket",
    description:
      "Japanese 13oz raw selvedge trucker jacket with copper rivets and clean boxy silhouette. Rich indigo hue with minimal creasing.",
    category: "Men",
    type: "Jacket",
    size: "M",
    condition: "Like New",
    tags: ["selvedge", "denim", "trucker", "indigo"],
    points: 1999,
    imageUrl:
      "https://images.unsplash.com/photo-1523205771623-e0faa4d2813d?auto=format&fit=crop&w=900&q=80",
  },
  {
    title: "Retro Suede Court Sneakers",
    description:
      "Off-white leather low-top sneakers with forest-green suede heel tabs and gum rubber outsoles. Freshly cleaned and sanitized.",
    category: "Footwear",
    type: "Sneakers",
    size: "UK 9",
    condition: "Good",
    tags: ["sneakers", "suede", "retro", "everyday"],
    points: 1499,
    imageUrl:
      "https://images.unsplash.com/photo-1560769629-975ec94e6a86?auto=format&fit=crop&w=900&q=80",
  },
  {
    title: "Hand-Woven Cashmere Blend Scarf",
    description:
      "Generously sized herringbone wrap scarf in warm oatmeal and forest tones. Ultra-soft brushed finish with fringed edges.",
    category: "Accessories",
    type: "Scarf",
    size: "One Size",
    condition: "New with Tags",
    tags: ["scarf", "cashmere", "winter", "gift"],
    points: 699,
    imageUrl:
      "https://images.unsplash.com/photo-1520903920243-00d872a2d1c9?auto=format&fit=crop&w=900&q=80",
  },
];

async function seedItems() {
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is missing in Rewear-backend/.env");
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB.");

  const users = await User.find({}).select("_id name email role").sort({ createdAt: 1 });
  if (users.length === 0) {
    console.log("No users found in database. Register at least one user first, then re-run this script.");
    return;
  }

  console.log(`Found ${users.length} existing user(s):`);
  users.forEach((u, idx) => {
    console.log(`  [${idx + 1}] ${u.name} (${u._id}) - role: ${u.role}`);
  });

  const regularUsers = users.filter((u) => u.role !== "admin");
  const targetUsers = regularUsers.length > 0 ? regularUsers : users;

  let insertedCount = 0;
  let updatedCount = 0;

  for (let i = 0; i < DUMMY_ITEMS.length; i++) {
    const template = DUMMY_ITEMS[i];
    const owner = targetUsers[i % targetUsers.length];

    const existing = await Item.findOne({ title: template.title }).select("_id points");
    if (existing) {
      if (existing.points !== template.points) {
        await Item.updateOne({ _id: existing._id }, { $set: { points: template.points } });
        updatedCount++;
        console.log(`  ~ Updated price for "${template.title}" -> Rs. ${template.points}`);
      }
      continue;
    }

    await Item.create({
      ...template,
      uploader: owner._id,
      isApproved: true,
      status: "available",
    });
    insertedCount++;
    console.log(`  + Seeded "${template.title}" (Rs. ${template.points}) -> ${owner.name}`);
  }

  // Also ensure any legacy non-seed items with tiny test values are scaled to realistic Rs prices
  const legacyPrices = {
    "Brown Hoodie": 699,
    "shirt": 499,
    "wjvmkmv": 349,
  };
  for (const [title, rsPrice] of Object.entries(legacyPrices)) {
    const res = await Item.updateMany(
      { title, points: { $lt: 100 } },
      { $set: { points: rsPrice } }
    );
    if (res.modifiedCount > 0) {
      updatedCount += res.modifiedCount;
      console.log(`  ~ Updated legacy item "${title}" -> Rs. ${rsPrice}`);
    }
  }

  console.log(`\nDone! Inserted: ${insertedCount}, Updated prices: ${updatedCount}.`);
}

seedItems()
  .catch((err) => {
    console.error("Seed failed:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
