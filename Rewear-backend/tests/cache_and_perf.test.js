const test = require("node:test");
const assert = require("node:assert/strict");

const Item = require("../models/Item");
const Message = require("../models/Message");
const Order = require("../models/Order");
const User = require("../models/User");
const Wishlist = require("../models/Wishlist");
const cache = require("../utils/cache");
const { getThreads, sendMessage } = require("../controllers/messageController");
const {
  getAdminUsers,
  getAdminOrders,
  updateUserStatus,
} = require("../controllers/adminController");
const { toggleWishlistItem } = require("../controllers/wishlistController");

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

test("RESP2 parser decodes SCAN array frames and multi-byte UTF-8 bulk strings", () => {
  const payload = "₹1,499 Jacket";
  const byteLen = Buffer.byteLength(payload, "utf8");
  const scanReply = Buffer.from(
    `*2\r\n$1\r\n0\r\n*2\r\n$15\r\ncatalog:filters\r\n$${byteLen}\r\n${payload}\r\n`
  );
  const parsed = cache._parseRespFrame(scanReply, 0);
  assert.ok(parsed);
  assert.deepEqual(parsed.value, ["0", ["catalog:filters", payload]]);
});

test("deleteCacheByPrefix invalidates both in-memory store and Redis keys via SCAN + DEL", async () => {
  const prevRedisUrl = process.env.REDIS_URL;
  process.env.REDIS_URL = "redis://127.0.0.1:6379";
  cache.clearMemoryCache();

  const redisCommands = [];
  cache._setRedisRunnerForTest(async (_url, args) => {
    redisCommands.push(args);
    if (args[0] === "SET") return "OK";
    if (args[0] === "SCAN" && args[1] === "0") {
      return ["42", ["catalog:filters", "catalog:trending:4"]];
    }
    if (args[0] === "SCAN" && args[1] === "42") {
      return ["0", ["catalog:trending:8"]];
    }
    if (args[0] === "DEL") return args.length - 1;
    return null;
  });

  try {
    await cache.setCache("catalog:filters", { ok: true }, 60);
    await cache.setCache("other:key", { keep: true }, 60);

    await cache.deleteCacheByPrefix("catalog:");

    // Memory store cleared for prefix, preserved for non-matching prefix
    process.env.REDIS_URL = "";
    assert.equal(await cache.getCache("catalog:filters"), null);
    assert.deepEqual(await cache.getCache("other:key"), { keep: true });

    assert.deepEqual(redisCommands, [
      ["SET", "catalog:filters", "{\"ok\":true}", "EX", "60"],
      ["SET", "other:key", "{\"keep\":true}", "EX", "60"],
      ["SCAN", "0", "MATCH", "catalog:*", "COUNT", "100"],
      ["DEL", "catalog:filters", "catalog:trending:4"],
      ["SCAN", "42", "MATCH", "catalog:*", "COUNT", "100"],
      ["DEL", "catalog:trending:8"],
    ]);
  } finally {
    cache._setRedisRunnerForTest(null);
    cache.clearMemoryCache();
    if (prevRedisUrl !== undefined) process.env.REDIS_URL = prevRedisUrl;
    else delete process.env.REDIS_URL;
  }
});

test("getThreads uses paginated MongoDB aggregation and sendMessage blocks suspended recipients", async () => {
  const originalAggregate = Message.aggregate;
  const originalUserFindById = User.findById;

  const userId = "507f1f77bcf86cd799439011";
  const peerId = "507f1f77bcf86cd799439022";
  let capturedPipeline = null;

  Message.aggregate = async (pipeline) => {
    capturedPipeline = pipeline;
    return [
      {
        metadata: [{ total: 1 }],
        threads: [
          {
            _id: `${userId}:${peerId}`,
            lastMessage: "Still available?",
            lastAt: new Date("2026-12-01T10:00:00Z"),
            senderId: peerId,
            recipientId: userId,
            itemId: null,
            unreadCount: 2,
            senderDocs: [{ _id: peerId, name: "Peer Seller" }],
            recipientDocs: [{ _id: userId, name: "Me" }],
            itemDocs: [],
          },
        ],
      },
    ];
  };

  User.findById = () => ({
    select: async () => ({ _id: peerId, name: "Suspended User", isSuspended: true }),
  });

  try {
    const res = createMockRes();
    await getThreads({ user: { _id: userId }, query: { page: "1", limit: "10" } }, res);
    assert.equal(res.statusCode, 200);
    assert.ok(Array.isArray(capturedPipeline));
    assert.equal(res.body.threads.length, 1);
    assert.equal(res.body.threads[0].unreadCount, 2);
    assert.equal(res.body.threads[0].peer.name, "Peer Seller");
    assert.deepEqual(res.body.pagination, {
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });

    const msgRes = createMockRes();
    await sendMessage(
      {
        user: { _id: userId, name: "Me" },
        body: { recipientId: peerId, text: "Hi there" },
      },
      msgRes
    );
    assert.equal(msgRes.statusCode, 403);
    assert.match(msgRes.body.message, /suspended/i);
  } finally {
    Message.aggregate = originalAggregate;
    User.findById = originalUserFindById;
  }
});

test("updateUserStatus hides active items on suspension and admin lists return pagination", async () => {
  const originalUserFindById = User.findById;
  const originalItemUpdateMany = Item.updateMany;
  const originalUserFind = User.find;
  const originalUserCount = User.countDocuments;
  const originalOrderFind = Order.find;
  const originalOrderCount = Order.countDocuments;

  const targetId = "507f1f77bcf86cd799439033";
  let hiddenItemsFilter = null;
  let hiddenItemsUpdate = null;

  User.findById = () => ({
    select: async () => ({
      _id: targetId,
      role: "user",
      isSuspended: false,
      suspendedReason: "",
      async save() {
        return this;
      },
    }),
  });
  Item.updateMany = async (filter, update) => {
    hiddenItemsFilter = filter;
    hiddenItemsUpdate = update;
  };
  User.find = () => ({
    select() { return this; },
    sort() { return this; },
    skip() { return this; },
    limit: async () => [{ _id: targetId, name: "Alice" }],
  });
  User.countDocuments = async () => 12;
  Order.find = () => ({
    populate() { return this; },
    sort() { return this; },
    skip() { return this; },
    limit: async () => [],
  });
  Order.countDocuments = async () => 0;

  try {
    const suspRes = createMockRes();
    await updateUserStatus(
      {
        params: { id: targetId },
        user: { _id: "507f1f77bcf86cd799439000" },
        body: { isSuspended: true, reason: "Policy violation" },
      },
      suspRes
    );
    assert.equal(suspRes.statusCode, 200);
    assert.deepEqual(hiddenItemsFilter, { uploader: targetId, status: "available" });
    assert.deepEqual(hiddenItemsUpdate, { $set: { status: "pending" } });

    const usersRes = createMockRes();
    await getAdminUsers({ query: { page: "2", limit: "5" } }, usersRes);
    assert.equal(usersRes.statusCode, 200);
    assert.deepEqual(usersRes.body.pagination, {
      page: 2,
      limit: 5,
      total: 12,
      totalPages: 3,
    });

    const ordersRes = createMockRes();
    await getAdminOrders({ query: { page: "1", limit: "10" } }, ordersRes);
    assert.equal(ordersRes.statusCode, 200);
    assert.equal(ordersRes.body.pagination.limit, 10);
  } finally {
    User.findById = originalUserFindById;
    Item.updateMany = originalItemUpdateMany;
    User.find = originalUserFind;
    User.countDocuments = originalUserCount;
    Order.find = originalOrderFind;
    Order.countDocuments = originalOrderCount;
  }
});

test("toggleWishlistItem uses atomic updates without double-incrementing on concurrent add", async () => {
  const originalItemFindById = Item.findById;
  const originalItemUpdateOne = Item.updateOne;
  const originalWishlistFindOneAndUpdate = Wishlist.findOneAndUpdate;
  const originalWishlistFindOne = Wishlist.findOne;

  const itemId = "507f1f77bcf86cd799439044";
  const userId = "507f1f77bcf86cd799439055";
  let incrementCalls = 0;

  Item.findById = () => ({ select: async () => ({ _id: itemId, isApproved: true }) });
  Item.updateOne = async () => {
    incrementCalls += 1;
  };

  let callCount = 0;
  Wishlist.findOneAndUpdate = async (filter) => {
    callCount += 1;
    // Call 1 ($pull): not present -> null
    // Call 2 ($setOnInsert upsert): returns doc
    // Call 3 ($addToSet with items: {$ne: itemId}): simulate lost race -> null
    if (callCount === 2) return { _id: "wl1", user: userId, items: [] };
    return null;
  };
  Wishlist.findOne = async () => ({ _id: "wl1", user: userId, items: [itemId] });

  try {
    const res = createMockRes();
    await toggleWishlistItem({ params: { itemId }, user: { _id: userId } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.saved, true);
    assert.equal(incrementCalls, 0);
  } finally {
    Item.findById = originalItemFindById;
    Item.updateOne = originalItemUpdateOne;
    Wishlist.findOneAndUpdate = originalWishlistFindOneAndUpdate;
    Wishlist.findOne = originalWishlistFindOne;
  }
});
