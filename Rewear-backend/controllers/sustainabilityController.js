const Item = require("../models/Item");
const Order = require("../models/Order");
const SwapRequest = require("../models/SwapRequest");

// Average circular garment impact estimates
const CO2_KG_PER_GARMENT = 8.2;
const WATER_LITERS_PER_GARMENT = 2700;

exports.getMySustainabilityImpact = async (req, res) => {
  try {
    const userId = req.user._id;

    const [purchasedOrders, soldItemsCount, acceptedSwaps] = await Promise.all([
      Order.find({ buyer: userId, paymentStatus: "paid" }).select("items"),
      Item.countDocuments({
        uploader: userId,
        status: { $in: ["sold", "redeemed", "swapped"] },
      }),
      SwapRequest.countDocuments({
        status: "accepted",
        $or: [{ requester: userId }, { owner: userId }],
      }),
    ]);

    const boughtCount = purchasedOrders.reduce(
      (sum, o) => sum + (o.items?.length || 0),
      0
    );

    // Avoid double-counting items already reflected in soldItemsCount vs swaps
    const circularActions = boughtCount + soldItemsCount;
    const co2SavedKg = Math.round(circularActions * CO2_KG_PER_GARMENT * 10) / 10;
    const waterSavedLiters = circularActions * WATER_LITERS_PER_GARMENT;

    res.json({
      impact: {
        itemsPurchased: boughtCount,
        itemsSoldOrSwapped: soldItemsCount,
        swapsCompleted: acceptedSwaps,
        circularGarmentsTotal: circularActions,
        co2SavedKg,
        waterSavedLiters,
      },
    });
  } catch (err) {
    console.error("Sustainability impact error:", err);
    res.status(500).json({ message: "Failed to calculate sustainability impact" });
  }
};
