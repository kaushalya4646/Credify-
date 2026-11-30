const prisma = require("../lib/prisma");

// POST /api/admin/system/cleanup — deletes only password reset tokens and
// two-factor codes that are already used or past their expiry. Nothing else.
async function cleanupExpiredData(req, res) {
  try {
    const now = new Date();
    const stale = { OR: [{ used: true }, { expiresAt: { lt: now } }] };
    const [resetTokens, twoFactorCodes] = await prisma.$transaction([
      prisma.passwordResetToken.deleteMany({ where: stale }),
      prisma.twoFactorCode.deleteMany({ where: stale }),
    ]);
    res.json({
      expiredPasswordResetTokens: resetTokens.count,
      expiredTwoFactorCodes: twoFactorCodes.count,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not clean up expired data." });
  }
}

module.exports = { cleanupExpiredData };
