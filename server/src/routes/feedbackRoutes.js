const express = require("express");
const { submitFeedback } = require("../controllers/feedbackController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();

// Any signed-in user can send feedback. Admins read it at GET /api/admin/feedback.
router.post("/", requireAuth, submitFeedback);

module.exports = router;
