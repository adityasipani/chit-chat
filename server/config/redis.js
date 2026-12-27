const { createClient } = require("redis");

let client = null;

// Redis is optional so the app still runs locally without it.
// Every caller must handle getRedis() returning null.
async function connectRedis() {
  const url = process.env.REDIS_URL;
  if (!url) {
    console.log("REDIS_URL not set: running without Redis");
    return null;
  }
  const c = createClient({
    url,
    socket: { reconnectStrategy: (retries) => Math.min(retries * 200, 5000) },
    disableOfflineQueue: true,
  });
  c.on("error", (err) => console.error("Redis error:", err.message));
  c.on("ready", () => console.log("Redis connected"));
  client = c;
  // Do not block startup if Redis is down; the client keeps retrying.
  c.connect().catch((err) => console.error("Redis connect:", err.message));
  return c;
}

const getRedis = () => (client && client.isReady ? client : null);

module.exports = { connectRedis, getRedis };
