const net = require("net");
const tls = require("tls");

const memoryStore = new Map();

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
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    const str = String(arg);
    out += `$${Buffer.byteLength(str, "utf8")}\r\n${str}\r\n`;
  }
  return out;
};

const sendRedisCommand = (redisUrl, args, timeoutMs = 1500) => {
  const cfg = parseRedisConfig(redisUrl);
  if (!cfg) return Promise.resolve(null);

  return new Promise((resolve) => {
    const connectOpts = { host: cfg.host, port: cfg.port };
    const socket = cfg.useTls
      ? tls.connect(connectOpts)
      : net.createConnection(connectOpts);

    let settled = false;
    let buffer = "";
    const commands = [];
    if (cfg.password) {
      commands.push(cfg.username ? ["AUTH", cfg.username, cfg.password] : ["AUTH", cfg.password]);
    }
    commands.push(args);

    const finish = (val) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(val);
    };

    socket.setTimeout(timeoutMs, () => finish(null));
    socket.on("error", () => finish(null));

    socket.on("connect", () => {
      socket.write(commands.map(encodeResp).join(""));
    });

    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split("\r\n");
      // Wait for at least as many top-level responses as commands sent
      if (lines.length < commands.length + 1) return;

      // Parse last command response
      const authOffset = cfg.password ? 1 : 0;
      const relevant = lines.slice(authOffset).join("\r\n");
      if (relevant.startsWith("+")) {
        finish(relevant.slice(1).split("\r\n")[0]);
      } else if (relevant.startsWith(":")) {
        finish(Number(relevant.slice(1).split("\r\n")[0]));
      } else if (relevant.startsWith("$-1")) {
        finish(null);
      } else if (relevant.startsWith("$")) {
        const firstCr = relevant.indexOf("\r\n");
        const len = parseInt(relevant.slice(1, firstCr), 10);
        const bodyStart = firstCr + 2;
        if (relevant.length >= bodyStart + len + 2) {
          finish(relevant.slice(bodyStart, bodyStart + len));
        }
      } else if (relevant.startsWith("-")) {
        finish(null);
      }
    });
  });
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

exports.deleteCacheByPrefix = async (prefix) => {
  for (const key of memoryStore.keys()) {
    if (key.startsWith(prefix)) {
      memoryStore.delete(key);
    }
  }
};

exports.clearMemoryCache = () => {
  memoryStore.clear();
};
