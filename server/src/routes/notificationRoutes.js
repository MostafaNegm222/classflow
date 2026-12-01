const express = require("express");
const followController = require("../controllers/followController");
const { protect } = require("../middleware/auth");

const router = express.Router();

router.get("/", protect, followController.listNotifications);
router.post("/read-all", protect, followController.markAllRead);

module.exports = router;
