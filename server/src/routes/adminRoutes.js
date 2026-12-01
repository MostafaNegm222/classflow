const express = require("express");
const adminService = require("../services/adminService");
const { protect, requireRole } = require("../middleware/auth");

const router = express.Router();

// Every admin route needs a logged-in account with the admin role.
router.use(protect, requireRole("admin"));

router.get("/users", async (req, res, next) => {
  try {
    res.json(await adminService.listUsers());
  } catch (err) {
    next(err);
  }
});

router.post("/users/:id/verify", async (req, res, next) => {
  try {
    res.json(await adminService.verifyUser(req.params.id));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
