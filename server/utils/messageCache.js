const { getRedis } = require("../config/redis");

const CACHE_TTL = 60 * 60; // 1 hour
const VERSION_TTL = 24 * 60 * 60; // must be longer than CACHE_TTL

const pair = (a, b) => [String(a), String(b)].sort().join(":");
const versionKey = (a, b) => `chat:version:${pair(a, b)}`;

// The version is part of the cache key. A new message bumps the version, so a
// slow reader can never leave an old copy where the next reader will find it.
async function getConversation(a, b, loadFromDb) {
  const redis = getRedis();
  if (!redis) return loadFromDb();
  let key;
  try {
    const version = (await redis.get(versionKey(a, b))) || "0";
    key = `chat:messages:${pair(a, b)}:${version}`;
    const cached = await redis.get(key);
    if (cached) return JSON.parse(cached);
  } catch (err) {
    console.error("Cache read:", err.message);
    return loadFromDb();
  }
  const messages = await loadFromDb();
  redis
    .set(key, JSON.stringify(messages), { EX: CACHE_TTL })
    .catch((err) => console.error("Cache write:", err.message));
  return messages;
}

async function invalidateConversation(a, b) {
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis
      .multi()
      .incr(versionKey(a, b))
      .expire(versionKey(a, b), VERSION_TTL)
      .exec();
  } catch (err) {
    console.error("Cache invalidate:", err.message);
  }
}

module.exports = { getConversation, invalidateConversation };
