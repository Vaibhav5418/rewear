const mongoose = require("mongoose");

const isTransactionUnsupportedError = (err) => {
  const msg = String(err?.message || "");
  return (
    err?.code === 20 ||
    err?.codeName === "IllegalOperation" ||
    msg.includes("Transaction numbers are only allowed on a replica set member or mongos") ||
    msg.includes("Sessions are not supported")
  );
};

/**
 * Runs `workFn(session)` inside a MongoDB ACID transaction when connected to a
 * replica set or mongos. Falls back to `workFn(null)` when disconnected
 * (unit tests) or running on standalone MongoDB without replica set support.
 */
exports.runInTransaction = async (workFn) => {
  if (mongoose.connection.readyState !== 1) {
    return workFn(null);
  }

  let session;
  try {
    session = await mongoose.startSession();
  } catch {
    return workFn(null);
  }

  try {
    let result;
    await session.withTransaction(async () => {
      result = await workFn(session);
    });
    return result;
  } catch (err) {
    if (isTransactionUnsupportedError(err)) {
      return workFn(null);
    }
    throw err;
  } finally {
    await session.endSession().catch(() => {});
  }
};
