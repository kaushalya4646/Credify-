const express = require("express");
const { getMySettings, updateMySettings } = require("../controllers/usersController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();

// Personal settings for any signed-in role.
router.get("/me/settings", requireAuth, getMySettings);
router.put("/me/settings", requireAuth, updateMySettings);

module.exports = router;
