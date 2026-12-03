const prisma = require("../lib/prisma");

// POST /api/admin/system/cleanup — deletes only password reset tokens, two-factor
// codes and password change codes that are already used or past their expiry.
// Nothing else.
async function cleanupExpiredData(req, res) {
  try {
    const now = new Date();
    const stale = { OR: [{ used: true }, { expiresAt: { lt: now } }] };
    const [resetTokens, twoFactorCodes, passwordChangeCodes] = await prisma.$transaction([
      prisma.passwordResetToken.deleteMany({ where: stale }),
      prisma.twoFactorCode.deleteMany({ where: stale }),
      prisma.passwordChangeCode.deleteMany({ where: stale }),
    ]);
    res.json({
      expiredPasswordResetTokens: resetTokens.count,
      expiredTwoFactorCodes: twoFactorCodes.count,
      expiredPasswordChangeCodes: passwordChangeCodes.count,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not clean up expired data." });
  }
}

module.exports = { cleanupExpiredData };
