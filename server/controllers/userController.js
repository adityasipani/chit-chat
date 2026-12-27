const User = require("../models/userModel");
const bcrypt = require("bcrypt");
const { signToken, revokeToken } = require("../utils/token");

const isText = (value, min, max) =>
  typeof value === "string" && value.length >= min && value.length <= max;

// Never send the password hash to the client.
const toPublicUser = (user) => ({
  _id: user._id,
  username: user.username,
  email: user.email,
  isAvatarImageSet: user.isAvatarImageSet,
  avatarImage: user.avatarImage,
});

module.exports.login = async (req, res, next) => {
  try {
    const { username, password } = req.body;
    const wrong = { msg: "Incorrect Username or Password", status: false };
    if (!isText(username, 1, 100) || !isText(password, 1, 200))
      return res.json(wrong);
    const user = await User.findOne({ username });
    if (!user) return res.json(wrong);
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) return res.json(wrong);
    return res.json({
      status: true,
      user: toPublicUser(user),
      token: signToken(user._id),
    });
  } catch (ex) {
    next(ex);
  }
};

module.exports.register = async (req, res, next) => {
  try {
    const { username, email, password } = req.body;
    if (
      !isText(username, 3, 20) ||
      !isText(email, 3, 50) ||
      !isText(password, 8, 72)
    )
      return res.json({
        msg: "Username needs 3-20 characters and password 8-72",
        status: false,
      });
    const usernameCheck = await User.findOne({ username });
    if (usernameCheck)
      return res.json({ msg: "Username already used", status: false });
    const emailCheck = await User.findOne({ email });
    if (emailCheck)
      return res.json({ msg: "Email already used", status: false });
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      email,
      username,
      password: hashedPassword,
    });
    return res.json({
      status: true,
      user: toPublicUser(user),
      token: signToken(user._id),
    });
  } catch (ex) {
    next(ex);
  }
};

module.exports.getAllUsers = async (req, res, next) => {
  try {
    const users = await User.find({ _id: { $ne: req.user.id } }).select([
      "username",
      "avatarImage",
      "_id",
    ]);
    return res.json(users);
  } catch (ex) {
    next(ex);
  }
};

module.exports.setAvatar = async (req, res, next) => {
  try {
    const avatarImage = req.body.image;
    if (!isText(avatarImage, 1, 50000))
      return res.status(400).json({ msg: "Invalid image", isSet: false });
    const { matchedCount } = await User.updateOne(
      { _id: req.user.id },
      { isAvatarImageSet: true, avatarImage }
    );
    if (!matchedCount)
      return res.status(404).json({ msg: "User not found", isSet: false });
    return res.json({ isSet: true, image: avatarImage });
  } catch (ex) {
    next(ex);
  }
};

module.exports.logOut = async (req, res, next) => {
  try {
    await revokeToken(req.user.token);
    // Close the live connections opened with this token, on every instance.
    req.app.get("io").in(`token:${req.user.token.jti}`).disconnectSockets(true);
    return res.status(200).send();
  } catch (ex) {
    next(ex);
  }
};
