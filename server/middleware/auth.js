const { verifyToken } = require("../utils/token");

// REST: expects "Authorization: Bearer <token>"
async function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  if (scheme !== "Bearer" || !token)
    return res.status(401).json({ msg: "Please log in", status: false });
  try {
    const payload = await verifyToken(token);
    req.user = { id: payload.sub, token: payload };
    return next();
  } catch (err) {
    return res
      .status(401)
      .json({ msg: "Session expired, please log in again", status: false });
  }
}

// Socket.io: the client sends the token in the handshake
async function requireSocketAuth(socket, next) {
  try {
    const payload = await verifyToken(socket.handshake.auth?.token);
    socket.userId = payload.sub;
    socket.tokenId = payload.jti;
    return next();
  } catch (err) {
    return next(new Error("unauthorized"));
  }
}

module.exports = { requireAuth, requireSocketAuth };
