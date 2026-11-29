const express = require("express");
const {
  getAllUsers,
  setUserActiveStatus,
  updateUser,
  resetUserPassword,
  deleteUser,
  getDashboard,
  getReports,
  getMyAdminProfile,
  updateMyAdminProfile,
} = require("../controllers/adminController");
const { getAdminSettings, updateAdminSettings } = require("../controllers/settingsController");
const { listFeedback } = require("../controllers/feedbackController");
const { listMarketingSubmissions } = require("../controllers/marketingController");
const { requireAuth, requireRole } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/me/profile", requireAuth, requireRole("ADMIN"), getMyAdminProfile);
router.put("/me/profile", requireAuth, requireRole("ADMIN"), updateMyAdminProfile);
router.get("/dashboard", requireAuth, requireRole("ADMIN"), getDashboard);
router.get("/reports", requireAuth, requireRole("ADMIN"), getReports);
router.get("/settings", requireAuth, requireRole("ADMIN"), getAdminSettings);
router.put("/settings", requireAuth, requireRole("ADMIN"), updateAdminSettings);
router.get("/feedback", requireAuth, requireRole("ADMIN"), listFeedback);
router.get("/marketing-submissions", requireAuth, requireRole("ADMIN"), listMarketingSubmissions);
router.get("/users", requireAuth, requireRole("ADMIN"), getAllUsers);
router.put("/users/:id/status", requireAuth, requireRole("ADMIN"), setUserActiveStatus);
router.put("/users/:id", requireAuth, requireRole("ADMIN"), updateUser);
router.post("/users/:id/reset-password", requireAuth, requireRole("ADMIN"), resetUserPassword);
router.delete("/users/:id", requireAuth, requireRole("ADMIN"), deleteUser);

module.exports = router;