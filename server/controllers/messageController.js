const mongoose = require("mongoose");
const Messages = require("../models/messageModel");
const {
  getConversation,
  invalidateConversation,
} = require("../utils/messageCache");

const isId = (id) => typeof id === "string" && mongoose.isValidObjectId(id);

module.exports.getMessages = async (req, res, next) => {
  try {
    const from = req.user.id;
    const { to } = req.body;
    if (!isId(to)) return res.status(400).json({ msg: "Invalid user id" });

    const messages = await getConversation(from, to, async () => {
      const docs = await Messages.find({ users: { $all: [from, to] } })
        .sort({ createdAt: 1 })
        .lean();
      return docs.map((m) => ({
        sender: m.sender.toString(),
        text: m.message.text,
      }));
    });

    res.json(
      messages.map((m) => ({ fromSelf: m.sender === from, message: m.text }))
    );
  } catch (ex) {
    next(ex);
  }
};

module.exports.addMessage = async (req, res, next) => {
  try {
    const from = req.user.id;
    const { to, message } = req.body;
    if (!isId(to)) return res.status(400).json({ msg: "Invalid user id" });
    if (typeof message !== "string" || !message.trim() || message.length > 5000)
      return res.status(400).json({ msg: "Invalid message" });

    await Messages.create({
      message: { text: message },
      users: [from, to],
      sender: from,
    });
    await invalidateConversation(from, to);

    // Sent only after it is saved, and "from" comes from the token.
    req.app.get("io").to(`user:${to}`).emit("msg-recieve", { from, message });
    return res.json({ msg: "Message added successfully." });
  } catch (ex) {
    next(ex);
  }
};
