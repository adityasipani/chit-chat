// Needs MongoDB and Redis running. Set MONGO_URL and REDIS_URL to test servers.
// Starts two copies of the app, to prove they share logins and messages.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const path = require("node:path");
const { createClient } = require("redis");
const { io } = require("socket.io-client");
const jwt = require("jsonwebtoken");

const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";
const MONGO_URL =
  process.env.MONGO_URL || "mongodb://localhost:27017/chat-test";
const JWT_SECRET = "test-secret-test-secret-test-secret-123";
const A = "http://localhost:5601";
const B = "http://localhost:5602";
const run = Date.now().toString(36).slice(-6);
const servers = [];
const sockets = [];
let redis, alice, bob, eve;

const call = async (base, url, { token, body, method = "POST" } = {}) => {
  const res = await fetch(base + url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return {
    status: res.status,
    data: text && text[0] !== "<" ? JSON.parse(text) : text,
  };
};
const connect = (base, token) =>
  new Promise((resolve, reject) => {
    const s = io(base, { auth: { token }, reconnection: false });
    sockets.push(s);
    s.on("connect", () => resolve(s));
    s.on("connect_error", reject);
  });
const next = (s, event, ms = 3000) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`no ${event}`)), ms);
    s.once(event, (d) => {
      clearTimeout(t);
      resolve(d);
    });
  });
const register = async (name) => {
  const { data } = await call(A, "/api/auth/register", {
    body: {
      username: `${name}_${run}`,
      email: `${name}_${run}@test.dev`,
      password: "password123",
    },
  });
  assert.equal(data.status, true, data.msg);
  return { id: data.user._id, token: data.token, user: data.user };
};

before(async () => {
  redis = createClient({ url: REDIS_URL });
  await redis.connect();
  for (const port of [5601, 5602])
    servers.push(
      spawn("node", ["index.js"], {
        cwd: path.join(__dirname, ".."),
        env: { ...process.env, PORT: port, MONGO_URL, REDIS_URL, JWT_SECRET },
        stdio: ["ignore", "ignore", "inherit"],
      })
    );
  for (const base of [A, B])
    for (let i = 0; ; i++) {
      const h = await call(base, "/api/health", { method: "GET" }).catch(
        () => null
      );
      if (h?.data.db === "up" && h.data.redis === "up") break;
      if (i > 60) throw new Error("server did not start");
      await new Promise((r) => setTimeout(r, 250));
    }
  [alice, bob, eve] = [
    await register("alice"),
    await register("bob"),
    await register("eve"),
  ];
});
after(async () => {
  sockets.forEach((s) => s.close());
  servers.forEach((s) => s.kill());
  await redis.quit();
});

test("register and login never return the password hash", async () => {
  assert.equal("password" in alice.user, false);
  const { data } = await call(A, "/api/auth/login", {
    body: { username: `alice_${run}`, password: "password123" },
  });
  assert.equal(data.status, true);
  assert.equal("password" in data.user, false);
  assert.equal(jwt.verify(data.token, JWT_SECRET).sub, alice.id);
});

test("login rejects a wrong password and query objects", async () => {
  for (const body of [
    { username: `alice_${run}`, password: "wrong-password" },
    { username: { $ne: null }, password: "password123" },
  ])
    assert.equal(
      (await call(A, "/api/auth/login", { body })).data.status,
      false
    );
});

test("API and socket reject missing, forged and expired tokens", async () => {
  const forged = jwt.sign({}, "some-other-secret-some-other-secret", {
    subject: alice.id,
  });
  const expired = jwt.sign({}, JWT_SECRET, {
    subject: alice.id,
    expiresIn: -10,
  });
  for (const token of [undefined, forged, expired]) {
    assert.equal(
      (await call(A, "/api/auth/allusers", { token, method: "GET" })).status,
      401
    );
    assert.equal(
      (await call(A, "/api/messages/getmsg", { token, body: { to: bob.id } }))
        .status,
      401
    );
    await assert.rejects(connect(A, token), /unauthorized/);
  }
});

test("a message reaches a user on another instance, and sender cannot be faked", async () => {
  const bobSocket = await connect(B, bob.token);
  const got = next(bobSocket, "msg-recieve");
  await call(A, "/api/messages/addmsg", {
    token: alice.token,
    body: { from: eve.id, to: bob.id, message: "hello bob" },
  });
  assert.deepEqual(await got, { from: alice.id, message: "hello bob" });
});

test("only the two people in a chat can read it", async () => {
  const read = (who, to) =>
    call(B, "/api/messages/getmsg", {
      token: who.token,
      body: { from: alice.id, to: to.id },
    });
  assert.deepEqual((await read(alice, bob)).data, [
    { fromSelf: true, message: "hello bob" },
  ]);
  assert.deepEqual((await read(bob, alice)).data, [
    { fromSelf: false, message: "hello bob" },
  ]);
  assert.deepEqual((await read(eve, bob)).data, []);
});

test("history is cached in Redis and refreshed after a new message", async () => {
  const pair = [alice.id, bob.id].sort().join(":");
  const get = () =>
    call(A, "/api/messages/getmsg", {
      token: alice.token,
      body: { to: bob.id },
    });
  await get();
  const key = `chat:messages:${pair}:${await redis.get(
    `chat:version:${pair}`
  )}`;
  assert.ok((await redis.ttl(key)) > 0);
  await redis.set(
    key,
    JSON.stringify([{ sender: bob.id, text: "from cache" }]),
    { EX: 60 }
  );
  assert.equal((await get()).data[0].message, "from cache");
  await call(B, "/api/messages/addmsg", {
    token: bob.token,
    body: { to: alice.id, message: "hi alice" },
  });
  assert.deepEqual(
    (await get()).data.map((m) => m.message),
    ["hello bob", "hi alice"]
  );
});

test("logout blocks the token and closes the socket on every instance", async () => {
  const s = await connect(B, eve.token);
  const closed = next(s, "disconnect");
  assert.equal(
    (await call(A, "/api/auth/logout", { token: eve.token })).status,
    200
  );
  await closed;
  assert.equal(
    (await call(B, "/api/auth/allusers", { token: eve.token, method: "GET" }))
      .status,
    401
  );
  await assert.rejects(connect(B, eve.token), /unauthorized/);
  const { jti } = jwt.decode(eve.token);
  assert.ok((await redis.ttl(`jwt:revoked:${jti}`)) > 6 * 24 * 3600);
});
