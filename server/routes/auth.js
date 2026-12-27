const {
  login,
  register,
  getAllUsers,
  setAvatar,
  logOut,
} = require("../controllers/userController");
const { requireAuth } = require("../middleware/auth");

const router = require("express").Router();

router.post("/login", login);
router.post("/register", register);
router.get("/allusers", requireAuth, getAllUsers);
router.post("/setavatar", requireAuth, setAvatar);
router.post("/logout", requireAuth, logOut);

module.exports = router;
