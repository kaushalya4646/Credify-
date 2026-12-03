const express = require("express");
const {
  register,
  login,
  me,
  changePassword,
  verifyPasswordChange,
  resendPasswordChange,
  forgotPassword,
  checkResetToken,
  resetPassword,
  verifyTwoFactor,
  resendTwoFactor,
  setTwoFactor,
} = require("../controllers/authController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", requireAuth, me);
router.post("/change-password", requireAuth, changePassword);
router.post("/change-password/verify", requireAuth, verifyPasswordChange);
router.post("/change-password/resend", requireAuth, resendPasswordChange);
// No sign-in needed: these are for people who can't sign in.
router.post("/forgot-password", forgotPassword);
router.post("/reset-password/check", checkResetToken);
router.post("/reset-password", resetPassword);
// Second step of a two-factor sign-in (uses the pending token from login).
router.post("/verify-2fa", verifyTwoFactor);
router.post("/resend-2fa", resendTwoFactor);
// Turn two-factor authentication on or off for your own account.
router.put("/2fa", requireAuth, setTwoFactor);

module.exports = router;