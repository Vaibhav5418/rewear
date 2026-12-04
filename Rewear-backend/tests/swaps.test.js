const test = require("node:test");
const assert = require("node:assert/strict");

const Item = require("../models/Item");
const Order = require("../models/Order");
const SwapRequest = require("../models/SwapRequest");
const User = require("../models/User");
const { createSwapRequest, respondToSwap } = require("../controllers/swapController");
const { getMySustainabilityImpact } = require("../controllers/sustainabilityController");

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

test("respondToSwap rolls back requestedItem if offeredItem lock fails", async () => {
  const originalSwapFindById = SwapRequest.findById;
  const originalUserFindById = User.findById;
  const originalItemFindOneAndUpdate = Item.findOneAndUpdate;
  const originalItemUpdateOne = Item.updateOne;

  const swapId = "507f1f77bcf86cd799439001";
  const ownerId = "507f1f77bcf86cd799439010";
  const reqItemId = "507f1f77bcf86cd799439020";
  const offItemId = "507f1f77bcf86cd799439030";

  let rolledBack = false;
  let lockCalls = 0;

  SwapRequest.findById = () => ({
    populate() { return this; },
    then(resolve) {
      resolve({
        _id: swapId,
        owner: { toString: () => ownerId },
        requester: "507f1f77bcf86cd799439099",
        status: "pending",
        requestedItem: { _id: reqItemId, title: "Trench Coat" },
        offeredItem: { _id: offItemId, title: "Chelsea Boots" },
      });
    },
  });
  User.findById = () => ({
    select: async () => ({ _id: "507f1f77bcf86cd799439099", isSuspended: false }),
  });

  Item.findOneAndUpdate = async () => {
    lockCalls += 1;
    return lockCalls === 1 ? { _id: reqItemId, title: "Trench Coat" } : null;
  };
  Item.updateOne = async (filter, update) => {
    if (filter._id === reqItemId && update?.$set?.status === "available") {
      rolledBack = true;
    }
  };

  try {
    const res = createMockRes();
    await respondToSwap(
      {
        params: { id: swapId },
        user: { _id: { toString: () => ownerId } },
        body: { action: "accept" },
      },
      res
    );

    assert.equal(res.statusCode, 409);
    assert.equal(rolledBack, true);
  } finally {
    SwapRequest.findById = originalSwapFindById;
    User.findById = originalUserFindById;
    Item.findOneAndUpdate = originalItemFindOneAndUpdate;
    Item.updateOne = originalItemUpdateOne;
  }
});

test("respondToSwap rejects accepting swap from suspended requester and createSwapRequest returns 409 on duplicate E11000", async () => {
  const originalSwapFindById = SwapRequest.findById;
  const originalUserFindById = User.findById;
  const originalItemFindById = Item.findById;
  const originalSwapFindOne = SwapRequest.findOne;
  const originalSwapCreate = SwapRequest.create;

  const swapId = "507f1f77bcf86cd799439001";
  const ownerId = "507f1f77bcf86cd799439010";
  const requesterId = "507f1f77bcf86cd799439099";
  const reqItemId = "507f1f77bcf86cd799439020";
  const offItemId = "507f1f77bcf86cd799439030";

  try {
    SwapRequest.findById = () => ({
      populate() { return this; },
      then(resolve) {
        resolve({
          _id: swapId,
          owner: { toString: () => ownerId },
          requester: requesterId,
          status: "pending",
          requestedItem: { _id: reqItemId, title: "Trench Coat" },
          offeredItem: { _id: offItemId, title: "Chelsea Boots" },
        });
      },
    });
    User.findById = () => ({ select: async () => ({ _id: requesterId, isSuspended: true }) });

    const resSuspended = createMockRes();
    await respondToSwap(
      {
        params: { id: swapId },
        user: { _id: { toString: () => ownerId } },
        body: { action: "accept" },
      },
      resSuspended
    );
    assert.equal(resSuspended.statusCode, 400);
    assert.match(resSuspended.body.message, /unavailable/i);

    let itemCall = 0;
    Item.findById = async () => {
      itemCall += 1;
      return itemCall === 1
        ? { _id: reqItemId, uploader: { toString: () => ownerId }, isApproved: true, status: "available" }
        : { _id: offItemId, uploader: { toString: () => requesterId }, isApproved: true, status: "available" };
    };
    User.findById = () => ({ select: async () => ({ _id: ownerId, isSuspended: false }) });
    SwapRequest.findOne = async () => null;
    SwapRequest.create = async () => {
      const err = new Error("Duplicate key");
      err.code = 11000;
      throw err;
    };

    const resDup = createMockRes();
    await createSwapRequest(
      {
        user: { _id: requesterId, name: "A" },
        body: { requestedItemId: reqItemId, offeredItemId: offItemId },
      },
      resDup
    );
    assert.equal(resDup.statusCode, 409);
  } finally {
    SwapRequest.findById = originalSwapFindById;
    User.findById = originalUserFindById;
    Item.findById = originalItemFindById;
    SwapRequest.findOne = originalSwapFindOne;
    SwapRequest.create = originalSwapCreate;
  }
});

test("getMySustainabilityImpact aggregates CO2e and water saved", async () => {
  const originalOrderFind = Order.find;
  const originalItemCount = Item.countDocuments;
  const originalSwapCount = SwapRequest.countDocuments;

  Order.find = () => ({ select: async () => [{ items: [{}, {}] }, { items: [{}] }] });
  Item.countDocuments = async () => 2;
  SwapRequest.countDocuments = async () => 1;

  try {
    const res = createMockRes();
    await getMySustainabilityImpact(
      { user: { _id: "507f1f77bcf86cd799439010" } },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.impact, {
      itemsPurchased: 3,
      itemsSoldOrSwapped: 2,
      swapsCompleted: 1,
      circularGarmentsTotal: 5,
      co2SavedKg: 41,
      waterSavedLiters: 13500,
    });
  } finally {
    Order.find = originalOrderFind;
    Item.countDocuments = originalItemCount;
    SwapRequest.countDocuments = originalSwapCount;
  }
});
