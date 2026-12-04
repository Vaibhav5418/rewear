const test = require("node:test");
const assert = require("node:assert/strict");

const Item = require("../models/Item");
const { clearMemoryCache } = require("../utils/cache");
const {
  getAllItems,
  getFilterMetadata,
  getItemById,
  updateItem,
} = require("../controllers/itemController");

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

test("getAllItems builds search, filter, sort, pagination and excludes own items", async () => {
  const originalFind = Item.find;
  const originalCount = Item.countDocuments;

  let capturedQuery = null;
  let capturedSort = null;
  let capturedSkip = null;
  let capturedLimit = null;

  Item.find = (q) => {
    capturedQuery = q;
    return {
      populate() { return this; },
      sort(s) { capturedSort = s; return this; },
      skip(sk) { capturedSkip = sk; return this; },
      limit(lm) { capturedLimit = lm; return this; },
      lean: async () => [{ _id: "item1", title: "Wool Coat", points: 1500 }],
    };
  };
  Item.countDocuments = async () => 19;

  try {
    const res = createMockRes();
    await getAllItems(
      {
        user: { _id: "user123" },
        query: {
          paginated: "true",
          page: "2",
          limit: "8",
          category: "Outerwear",
          minPrice: "1000",
          maxPrice: "3000",
          sort: "price_asc",
          search: "wool",
        },
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.pagination, {
      page: 2,
      limit: 8,
      total: 19,
      totalPages: 3,
    });
    assert.deepEqual(capturedQuery.uploader, { $ne: "user123" });
    assert.deepEqual(capturedQuery.points, { $gte: 1000, $lte: 3000 });
    assert.equal(capturedSkip, 8);
    assert.equal(capturedLimit, 8);
    assert.deepEqual(capturedSort, { points: 1, createdAt: -1 });
  } finally {
    Item.find = originalFind;
    Item.countDocuments = originalCount;
  }
});

test("getFilterMetadata serves cached response on second request", async () => {
  clearMemoryCache();
  const originalDistinct = Item.distinct;
  const originalAggregate = Item.aggregate;
  let dbCalls = 0;

  Item.distinct = async (field) => {
    dbCalls += 1;
    if (field === "category") return ["Outerwear", "Tops"];
    if (field === "size") return ["M", "L"];
    return ["Like New"];
  };
  Item.aggregate = async () => [{ minPrice: 699, maxPrice: 2499 }];

  try {
    const res1 = createMockRes();
    await getFilterMetadata({ query: {} }, res1);
    assert.equal(dbCalls, 3);
    assert.deepEqual(res1.body.priceRange, { min: 699, max: 2499 });

    const res2 = createMockRes();
    await getFilterMetadata({ query: {} }, res2);
    assert.equal(dbCalls, 3, "Expected second call to hit cache");
  } finally {
    Item.distinct = originalDistinct;
    Item.aggregate = originalAggregate;
    clearMemoryCache();
  }
});

test("updateItem forbids non-owner non-admin users with 403", async () => {
  const originalFindById = Item.findById;
  const itemId = "507f1f77bcf86cd799439011";
  Item.findById = async () => ({
    _id: itemId,
    uploader: { toString: () => "507f1f77bcf86cd799439099" },
    status: "available",
  });

  try {
    const res = createMockRes();
    await updateItem(
      {
        params: { id: itemId },
        user: { id: "507f1f77bcf86cd799439012", role: "user" },
        body: { title: "Updated" },
      },
      res
    );

    assert.equal(res.statusCode, 403);
  } finally {
    Item.findById = originalFindById;
  }
});

test("getItemById hides pending/rejected items from guests and allows owner/admin without owner view inflation", async () => {
  const originalFindById = Item.findById;
  const originalUpdateOne = Item.updateOne;
  const itemId = "507f1f77bcf86cd799439011";
  const ownerId = "507f1f77bcf86cd799439099";
  let viewIncrementCalls = 0;

  Item.findById = () => ({
    populate: async () => ({
      _id: itemId,
      title: "Pending Coat",
      uploader: { _id: ownerId, name: "Seller" },
      status: "available",
      isApproved: false,
      moderationStatus: "pending",
      viewsCount: 5,
    }),
  });
  Item.updateOne = async () => {
    viewIncrementCalls += 1;
  };

  try {
    const guestRes = createMockRes();
    await getItemById({ params: { id: itemId } }, guestRes);
    assert.equal(guestRes.statusCode, 404);
    assert.equal(viewIncrementCalls, 0);

    const ownerRes = createMockRes();
    await getItemById(
      { params: { id: itemId }, user: { _id: ownerId, role: "user" } },
      ownerRes
    );
    assert.equal(ownerRes.statusCode, 200);
    assert.equal(viewIncrementCalls, 0);

    const adminRes = createMockRes();
    await getItemById(
      { params: { id: itemId }, user: { _id: "507f1f77bcf86cd799439001", role: "admin" } },
      adminRes
    );
    assert.equal(adminRes.statusCode, 200);
  } finally {
    Item.findById = originalFindById;
    Item.updateOne = originalUpdateOne;
  }
});

test("updateItem rejects external existingImages injection with 400 and resets isApproved on content edits", async () => {
  const originalFindById = Item.findById;
  const itemId = "507f1f77bcf86cd799439011";
  const ownerId = "507f1f77bcf86cd799439099";

  const makeItemDoc = () => ({
    _id: itemId,
    title: "Wool Coat",
    description: "Warm coat",
    points: 1500,
    images: ["https://res.cloudinary.com/demo/image/upload/v1/coat.jpg"],
    imageUrl: "https://res.cloudinary.com/demo/image/upload/v1/coat.jpg",
    tags: ["wool"],
    uploader: { toString: () => ownerId },
    status: "available",
    isApproved: true,
    moderationStatus: "approved",
    rejectionReason: "",
    async save() {
      return this;
    },
  });

  try {
    // 1. Arbitrary external image URL rejected with 400
    Item.findById = async () => makeItemDoc();
    const evilRes = createMockRes();
    await updateItem(
      {
        params: { id: itemId },
        user: { id: ownerId, role: "user" },
        body: { existingImages: JSON.stringify(["https://evil.example/track.png"]) },
      },
      evilRes
    );
    assert.equal(evilRes.statusCode, 400);
    assert.match(evilRes.body.message, /must belong to this listing/i);

    // 2. Content edit by seller resets isApproved=false and moderationStatus=pending
    Item.findById = async () => makeItemDoc();
    const editRes = createMockRes();
    await updateItem(
      {
        params: { id: itemId },
        user: { id: ownerId, role: "user" },
        body: { title: "Updated Wool Coat" },
      },
      editRes
    );
    assert.equal(editRes.statusCode, 200);
    assert.equal(editRes.body.item.isApproved, false);
    assert.equal(editRes.body.item.moderationStatus, "pending");

    // 3. Availability pause-only update keeps approval intact
    Item.findById = async () => makeItemDoc();
    const pauseRes = createMockRes();
    await updateItem(
      {
        params: { id: itemId },
        user: { id: ownerId, role: "user" },
        body: { status: "pending" },
      },
      pauseRes
    );
    assert.equal(pauseRes.statusCode, 200);
    assert.equal(pauseRes.body.item.status, "pending");
    assert.equal(pauseRes.body.item.isApproved, true);
  } finally {
    Item.findById = originalFindById;
  }
});
