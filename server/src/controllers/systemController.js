const prisma = require("../lib/prisma");
const { getSettings } = require("../lib/settings");
const { deleteUserIfNothingToLose } = require("./adminController");

const DAY_MS = 24 * 60 * 60 * 1000;
const VERIFICATION_LINK_DAYS = 1; // registration links last 24 hours
const UNVERIFIED_GRACE_DAYS = 7; // kept this long after their last link expired

// Sign-ups that never verified their email, whose last verification link expired
// more than UNVERIFIED_GRACE_DAYS ago. Only while verification is required: with it
// off, unverified accounts can be used normally. Admin accounts are never included
// (an invited admin finishes setup through their own link). Accounts whose address
// was verified before (emailVerifiedAt set, e.g. an admin changed it) aren't either.
async function abandonedSignUps(now) {
  if (!(await getSettings()).requireEmailVerification) return [];
  const cutoff = new Date(now.getTime() - UNVERIFIED_GRACE_DAYS * DAY_MS);
  return prisma.user.findMany({
    where: {
      emailVerified: false,
      emailVerifiedAt: null,
      role: { not: "ADMIN" },
      createdAt: { lt: new Date(cutoff.getTime() - VERIFICATION_LINK_DAYS * DAY_MS) },
      emailVerificationTokens: { none: { expiresAt: { gte: cutoff } } },
    },
    select: { id: true },
  });
}

// The newest verification link of each account that's still unverified. It's kept even
// once expired: it records when they were last sent a link, which is what the 7-day
// grace period above counts from. It goes when the account is verified or removed.
async function latestLinksOfUnverified() {
  const users = await prisma.user.findMany({
    where: { emailVerified: false },
    select: { emailVerificationTokens: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true } } },
  });
  return users.flatMap((u) => u.emailVerificationTokens.map((t) => t.id));
}

// POST /api/admin/system/cleanup — deletes password reset tokens, two-factor codes,
// password change codes and email verification links that are already used or past
// their expiry (except each unverified account's newest link, see above), and
// abandoned unverified sign-ups (see above) that have nothing to lose: any profile
// details or activity keeps the account. Nothing else.
async function cleanupExpiredData(req, res) {
  try {
    const now = new Date();
    const candidates = await abandonedSignUps(now);
    const keepLinks = await latestLinksOfUnverified();
    const stale = { OR: [{ used: true }, { expiresAt: { lt: now } }] };
    const [resetTokens, twoFactorCodes, passwordChangeCodes, verificationTokens] = await prisma.$transaction([
      prisma.passwordResetToken.deleteMany({ where: stale }),
      prisma.twoFactorCode.deleteMany({ where: stale }),
      prisma.passwordChangeCode.deleteMany({ where: stale }),
      prisma.emailVerificationToken.deleteMany({ where: { AND: [stale, { id: { notIn: keepLinks } }] } }),
    ]);
    let removedAccounts = 0;
    let keptAccounts = 0;
    for (const { id } of candidates) {
      try {
        const result = await deleteUserIfNothingToLose(id);
        if (result.deleted) removedAccounts++;
        else if (result.blockers) keptAccounts++;
      } catch (err) {
        // Something started referencing it meanwhile: keep it.
        if (err.code !== "P2003") throw err;
        keptAccounts++;
      }
    }
    if (removedAccounts) console.log(`Cleanup removed ${removedAccounts} abandoned unverified account(s).`);
    res.json({
      expiredPasswordResetTokens: resetTokens.count,
      expiredTwoFactorCodes: twoFactorCodes.count,
      expiredPasswordChangeCodes: passwordChangeCodes.count,
      expiredEmailVerificationTokens: verificationTokens.count,
      removedUnverifiedAccounts: removedAccounts,
      keptUnverifiedAccounts: keptAccounts, // abandoned but with profile details or activity
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not clean up expired data." });
  }
}

module.exports = { cleanupExpiredData };
