const express = require("express");
const { listNotifications, unreadCount, markRead, markAllRead } = require("../controllers/notificationsController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();

// Any signed-in role; everything is scoped to the caller's own notifications.
// Fixed paths before "/:id" routes.
router.get("/", requireAuth, listNotifications);
router.get("/unread-count", requireAuth, unreadCount);
router.put("/read-all", requireAuth, markAllRead);
router.put("/:id/read", requireAuth, markRead);

module.exports = router;
