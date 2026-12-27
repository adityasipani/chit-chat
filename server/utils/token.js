const { randomUUID } = require("crypto");
const jwt = require("jsonwebtoken");
const { getRedis } = require("../config/redis");

const EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";
const revokedKey = (jti) => `jwt:revoked:${jti}`;
// Used only when Redis is not available (single instance, lost on restart).
const revokedInMemory = new Map();

const signToken = (userId) =>
  jwt.sign({}, process.env.JWT_SECRET, {
    subject: String(userId),
    jwtid: randomUUID(),
    expiresIn: EXPIRES_IN,
  });

async function verifyToken(token) {
  const payload = jwt.verify(token, process.env.JWT_SECRET, {
    algorithms: ["HS256"],
  });
  if (revokedInMemory.has(payload.jti)) throw new Error("Token revoked");
  const redis = getRedis();
  if (redis && (await redis.exists(revokedKey(payload.jti))))
    throw new Error("Token revoked");
  return payload;
}

// Logout: remember the token id only until the token would have expired anyway.
async function revokeToken({ jti, exp }) {
  const now = Math.floor(Date.now() / 1000);
  const ttl = exp - now;
  if (ttl <= 0) return;
  for (const [id, until] of revokedInMemory)
    if (until <= now) revokedInMemory.delete(id);
  revokedInMemory.set(jti, exp);
  const redis = getRedis();
  if (redis) await redis.set(revokedKey(jti), "1", { EX: ttl });
}

module.exports = { signToken, verifyToken, revokeToken };
