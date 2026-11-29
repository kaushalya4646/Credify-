const express = require("express");
const { getContentPage, getHelpCenter } = require("../controllers/contentController");

// Public content pages (no sign-in). Admin editing lives under /api/admin/content.
const router = express.Router();

// "help-center" before ":pageKey" so it isn't read as a page key.
router.get("/help-center", getHelpCenter);
router.get("/:pageKey", getContentPage);

module.exports = router;
