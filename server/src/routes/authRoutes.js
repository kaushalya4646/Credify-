const express = require("express");
const { register, login, me, changePassword, forgotPassword, checkResetToken, resetPassword } = require("../controllers/authController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", requireAuth, me);
router.post("/change-password", requireAuth, changePassword);
// No sign-in needed: these are for people who can't sign in.
router.post("/forgot-password", forgotPassword);
router.post("/reset-password/check", checkResetToken);
router.post("/reset-password", resetPassword);

module.exports = router;