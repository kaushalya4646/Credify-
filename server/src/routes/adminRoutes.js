const express = require("express");
const {
  getAllUsers,
  setUserActiveStatus,
  updateUser,
  resetUserPassword,
  createAdminUser,
  deleteUser,
  getDashboard,
  getReports,
  getMyAdminProfile,
  updateMyAdminProfile,
} = require("../controllers/adminController");
const { getAdminSettings, updateAdminSettings } = require("../controllers/settingsController");
const { scheduleMaintenance, cancelScheduledMaintenance, setEstimatedEnd, clearEstimatedEnd } = require("../controllers/maintenanceController");
const { cleanupExpiredData } = require("../controllers/systemController");
const { listFeedback } = require("../controllers/feedbackController");
const { listMarketingSubmissions } = require("../controllers/marketingController");
const content = require("../controllers/contentController");
const { requireAuth, requireRole } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/me/profile", requireAuth, requireRole("ADMIN"), getMyAdminProfile);
router.put("/me/profile", requireAuth, requireRole("ADMIN"), updateMyAdminProfile);
router.get("/dashboard", requireAuth, requireRole("ADMIN"), getDashboard);
router.get("/reports", requireAuth, requireRole("ADMIN"), getReports);
router.get("/settings", requireAuth, requireRole("ADMIN"), getAdminSettings);
router.put("/settings", requireAuth, requireRole("ADMIN"), updateAdminSettings);
router.post("/maintenance/schedule", requireAuth, requireRole("ADMIN"), scheduleMaintenance);
router.delete("/maintenance/schedule", requireAuth, requireRole("ADMIN"), cancelScheduledMaintenance);
router.put("/maintenance/estimated-end", requireAuth, requireRole("ADMIN"), setEstimatedEnd);
router.delete("/maintenance/estimated-end", requireAuth, requireRole("ADMIN"), clearEstimatedEnd);
router.post("/system/cleanup", requireAuth, requireRole("ADMIN"), cleanupExpiredData);
router.get("/feedback", requireAuth, requireRole("ADMIN"), listFeedback);
router.get("/marketing-submissions", requireAuth, requireRole("ADMIN"), listMarketingSubmissions);

// Public content editing. Help Center routes come before "/content/:pageKey".
const admin = [requireAuth, requireRole("ADMIN")];
router.post("/content/help-center/categories", ...admin, content.createCategory);
router.put("/content/help-center/categories/:id/move", ...admin, content.moveCategory);
router.put("/content/help-center/categories/:id", ...admin, content.updateCategory);
router.delete("/content/help-center/categories/:id", ...admin, content.deleteCategory);
router.post("/content/help-center/categories/:categoryId/faqs", ...admin, content.createFaq);
router.put("/content/help-center/faqs/:id/move", ...admin, content.moveFaq);
router.put("/content/help-center/faqs/:id", ...admin, content.updateFaq);
router.delete("/content/help-center/faqs/:id", ...admin, content.deleteFaq);
router.put("/content/:pageKey", ...admin, content.updateContentPage);
router.get("/users", requireAuth, requireRole("ADMIN"), getAllUsers);
router.post("/users", requireAuth, requireRole("ADMIN"), createAdminUser);
router.put("/users/:id/status", requireAuth, requireRole("ADMIN"), setUserActiveStatus);
router.put("/users/:id", requireAuth, requireRole("ADMIN"), updateUser);
router.post("/users/:id/reset-password", requireAuth, requireRole("ADMIN"), resetUserPassword);
router.delete("/users/:id", requireAuth, requireRole("ADMIN"), deleteUser);

module.exports = router;