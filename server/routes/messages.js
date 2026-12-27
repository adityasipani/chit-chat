const { addMessage, getMessages } = require("../controllers/messageController");
const { requireAuth } = require("../middleware/auth");
const router = require("express").Router();

router.use(requireAuth);
router.post("/addmsg/", addMessage);
router.post("/getmsg/", getMessages);

module.exports = router;
