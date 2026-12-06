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
  verifyEmail,
  resendVerification,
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
// Email verification: the link from the registration email, and a new link
// (optionally to a corrected address) using the pending token from register/login.
router.post("/verify-email", verifyEmail);
router.post("/resend-verification", resendVerification);
// Second step of a two-factor sign-in (uses the pending token from login).
router.post("/verify-2fa", verifyTwoFactor);
router.post("/resend-2fa", resendTwoFactor);
// Turn two-factor authentication on or off for your own account.
router.put("/2fa", requireAuth, setTwoFactor);

module.exports = router;