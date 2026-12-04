const net = require("net");
const tls = require("tls");

const memoryStore = new Map();
const clientPool = new Map();
let customRedisRunnerForTest = null;

const parseRedisConfig = (redisUrl) => {
  try {
    const parsed = new URL(redisUrl);
    return {
      host: parsed.hostname || "127.0.0.1",
      port: Number(parsed.port) || 6379,
      password: parsed.password ? decodeURIComponent(parsed.password) : null,
      username: parsed.username ? decodeURIComponent(parsed.username) : null,
      useTls: parsed.protocol === "rediss:",
    };
  } catch {
    return null;
  }
};

const encodeResp = (args) => {
  const parts = [`*${args.length}\r\n`];
  for (const arg of args) {
    const str = String(arg);
    parts.push(`$${Buffer.byteLength(str, "utf8")}\r\n${str}\r\n`);
  }
  return parts.join("");
};

/**
 * Parses a single RESP2 frame from `buf` starting at `offset`.
 * Uses Buffer byte offsets so multi-byte UTF-8 payloads parse accurately.
 */
const parseRespFrame = (buf, offset = 0) => {
  if (offset >= buf.length) return null;
  const prefix = String.fromCharCode(buf[offset]);
  const lineEnd = buf.indexOf("\r\n", offset);
  if (lineEnd === -1) return null;

  const line = buf.subarray(offset + 1, lineEnd).toString("utf8");
  const afterLine = lineEnd + 2;

  if (prefix === "+") {
    return { value: line, nextOffset: afterLine };
  }
  if (prefix === "-") {
    return { value: null, error: line, nextOffset: afterLine };
  }
  if (prefix === ":") {
    return { value: Number(line), nextOffset: afterLine };
  }
  if (prefix === "$") {
    const len = Number.parseInt(line, 10);
    if (len === -1) {
      return { value: null, nextOffset: afterLine };
    }
    const bodyEnd = afterLine + len;
    if (buf.length < bodyEnd + 2) return null;
    return {
      value: buf.subarray(afterLine, bodyEnd).toString("utf8"),
      nextOffset: bodyEnd + 2,
    };
  }
  if (prefix === "*") {
    const count = Number.parseInt(line, 10);
    if (count === -1) {
      return { value: null, nextOffset: afterLine };
    }
    const items = [];
    let cursor = afterLine;
    for (let i = 0; i < count; i += 1) {
      const parsedItem = parseRespFrame(buf, cursor);
      if (!parsedItem) return null;
      items.push(parsedItem.value);
      cursor = parsedItem.nextOffset;
    }
    return { value: items, nextOffset: cursor };
  }

  return null;
};

class PooledRedisClient {
  constructor(redisUrl, cfg) {
    this.redisUrl = redisUrl;
    this.cfg = cfg;
    this.socket = null;
    this.connecting = null;
    this.buffer = Buffer.alloc(0);
    this.inFlight = null;
    this.queue = [];
  }

  destroy() {
    if (this.socket) {
      this.socket.destroy();
      this.socket = null;
    }
    this.connecting = null;
    this.buffer = Buffer.alloc(0);
    if (this.inFlight) {
      clearTimeout(this.inFlight.timer);
      this.inFlight.resolve(null);
      this.inFlight = null;
    }
    while (this.queue.length > 0) {
      const item = this.queue.shift();
      clearTimeout(item.timer);
      item.resolve(null);
    }
    clientPool.delete(this.redisUrl);
  }

  async ensureConnected() {
    if (this.socket && !this.socket.destroyed) return true;
    if (this.connecting) return this.connecting;

    this.connecting = new Promise((resolve) => {
      const connectOpts = { host: this.cfg.host, port: this.cfg.port };
      const socket = this.cfg.useTls
        ? tls.connect(connectOpts)
        : net.createConnection(connectOpts);

      socket.unref?.();
      this.socket = socket;

      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        this.connecting = null;
        if (!ok) this.destroy();
        resolve(ok);
      };

      const connectTimeout = setTimeout(() => done(false), 1500);
      connectTimeout.unref?.();

      socket.on("error", () => done(false));
      socket.on("close", () => this.destroy());
      socket.on("data", (chunk) => this.handleData(chunk));

      socket.on("connect", async () => {
        clearTimeout(connectTimeout);
        if (this.cfg.password) {
          const authArgs = this.cfg.username
            ? ["AUTH", this.cfg.username, this.cfg.password]
            : ["AUTH", this.cfg.password];
          const authReply = await this.dispatchRaw(authArgs, 1500);
          if (!authReply) {
            done(false);
            return;
          }
        }
        done(true);
      });
    });

    return this.connecting;
  }

  handleData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.inFlight) {
      const frame = parseRespFrame(this.buffer, 0);
      if (!frame) break;
      this.buffer = this.buffer.subarray(frame.nextOffset);
      const current = this.inFlight;
      this.inFlight = null;
      clearTimeout(current.timer);
      current.resolve(frame.error ? null : frame.value);
      this.flushQueue();
    }
  }

  flushQueue() {
    if (this.inFlight || this.queue.length === 0) return;
    if (!this.socket || this.socket.destroyed) {
      this.destroy();
      return;
    }
    const next = this.queue.shift();
    this.inFlight = next;
    this.socket.write(encodeResp(next.args));
  }

  dispatchRaw(args, timeoutMs = 1500) {
    return new Promise((resolve) => {
      if (!this.socket || this.socket.destroyed) {
        resolve(null);
        return;
      }
      const entry = {
        args,
        resolve,
        timer: setTimeout(() => {
          this.destroy();
          resolve(null);
        }, timeoutMs),
      };
      entry.timer.unref?.();
      this.queue.push(entry);
      this.flushQueue();
    });
  }

  async command(args, timeoutMs = 1500) {
    const ok = await this.ensureConnected();
    if (!ok) return null;
    return this.dispatchRaw(args, timeoutMs);
  }
}

const sendRedisCommand = async (redisUrl, args, timeoutMs = 1500) => {
  if (customRedisRunnerForTest) {
    return customRedisRunnerForTest(redisUrl, args);
  }
  const cfg = parseRedisConfig(redisUrl);
  if (!cfg) return null;

  let client = clientPool.get(redisUrl);
  if (!client) {
    client = new PooledRedisClient(redisUrl, cfg);
    clientPool.set(redisUrl, client);
  }
  return client.command(args, timeoutMs);
};

exports.getCache = async (key) => {
  if (process.env.REDIS_URL) {
    const raw = await sendRedisCommand(process.env.REDIS_URL, ["GET", key]);
    if (raw !== null) {
      try {
        return JSON.parse(raw);
      } catch {
        return null;
      }
    }
  }

  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryStore.delete(key);
    return null;
  }
  return entry.value;
};

exports.setCache = async (key, value, ttlSeconds = 60) => {
  const expiresAt = Date.now() + ttlSeconds * 1000;
  memoryStore.set(key, { value, expiresAt });

  if (process.env.REDIS_URL) {
    await sendRedisCommand(process.env.REDIS_URL, [
      "SET",
      key,
      JSON.stringify(value),
      "EX",
      String(ttlSeconds),
    ]);
  }
};

exports.consumeCache = async (key) => {
  let memoryValue = null;
  const entry = memoryStore.get(key);
  if (entry) {
    memoryStore.delete(key);
    if (Date.now() <= entry.expiresAt) {
      memoryValue = entry.value;
    }
  }

  if (process.env.REDIS_URL) {
    const raw = await sendRedisCommand(process.env.REDIS_URL, ["GET", key]);
    if (raw !== null) {
      await sendRedisCommand(process.env.REDIS_URL, ["DEL", key]);
      try {
        return JSON.parse(raw);
      } catch {
        return null;
      }
    }
  }

  return memoryValue;
};

exports.deleteCacheByPrefix = async (prefix) => {
  for (const key of memoryStore.keys()) {
    if (key.startsWith(prefix)) {
      memoryStore.delete(key);
    }
  }

  if (process.env.REDIS_URL) {
    let cursor = "0";
    let iterations = 0;
    do {
      iterations += 1;
      const reply = await sendRedisCommand(process.env.REDIS_URL, [
        "SCAN",
        cursor,
        "MATCH",
        `${prefix}*`,
        "COUNT",
        "100",
      ]);
      if (!Array.isArray(reply) || reply.length < 2) break;
      cursor = String(reply[0] ?? "0");
      const matchedKeys = Array.isArray(reply[1]) ? reply[1].filter(Boolean) : [];
      if (matchedKeys.length > 0) {
        await sendRedisCommand(process.env.REDIS_URL, ["DEL", ...matchedKeys]);
      }
    } while (cursor !== "0" && iterations < 50);
  }
};

exports.closeRedisClients = () => {
  for (const client of clientPool.values()) {
    client.destroy();
  }
  clientPool.clear();
};

exports.clearMemoryCache = () => {
  memoryStore.clear();
};

exports._parseRespFrame = parseRespFrame;
exports._setRedisRunnerForTest = (fn) => {
  customRedisRunnerForTest = fn;
};
