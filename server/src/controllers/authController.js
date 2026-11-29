const crypto = require("crypto");
const bcrypt = require("bcrypt");
const prisma = require("../lib/prisma");
const jwt = require("jsonwebtoken");
const { getSettings } = require("../lib/settings");
const { sendMail } = require("../lib/mailer");

async function register(req, res) {
  try {
    const { email, password, name, role } = req.body;

    if (!email || !password || !name || !role) {
      return res.status(400).json({ error: "Email, password, name, and role are required." });
    }

    const settings = await getSettings();
    if (!settings.allowRegistration) {
      return res.status(403).json({ error: "Registration is currently closed. Please try again later." });
    }
    if (role === "RECRUITER" && !settings.allowRecruiterRegistration) {
      return res.status(403).json({ error: "Recruiter registration is currently closed." });
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        name,
        role,
        ...(role === "CANDIDATE" ? { candidateProfile: { create: {} } } : {}),
        ...(role === "RECRUITER" ? { recruiterProfile: { create: {} } } : {}),
      },
    });

    res.status(201).json({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong during registration." });
  }
}

async function login(req, res) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    // Checked after the password so this doesn't reveal which emails exist.
    if (!user.isActive) {
      return res.status(403).json({ error: "This account has been suspended. Contact an administrator.", code: "ACCOUNT_SUSPENDED" });
    }

    // Maintenance mode: only admins can sign in.
    const settings = await getSettings();
    if (settings.platformDisabled && user.role !== "ADMIN") {
      return res.status(503).json({ error: "Credify is under maintenance. Please try again later.", code: "PLATFORM_DISABLED" });
    }

    const token = jwt.sign(
      { userId: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: `${settings.sessionTimeoutMinutes}m` }
    );

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        theme: user.theme, // applied app-wide as soon as they sign in
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong during login." });
  }
}

async function me(req, res) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      theme: user.theme,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong." });
  }
}

const MIN_PASSWORD_LENGTH = 8;

// POST /api/auth/change-password, for any logged-in user.
async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (typeof currentPassword !== "string" || !currentPassword) {
      return res.status(400).json({ error: "Current password is required." });
    }
    if (typeof newPassword !== "string" || newPassword.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters.` });
    }

    const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: "Current password is incorrect." });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });

    res.json({ message: "Password changed." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not change password." });
  }
}

// ---- Forgot / reset password ----

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const FORGOT_PASSWORD_MESSAGE = "If an account with that email exists, we've sent a reset link.";
const RESET_TOKEN_ERRORS = {
  invalid: "This reset link isn't valid. Request a new one.",
  expired: "This reset link has expired. Request a new one.",
  used: "This reset link has already been used. Request a new one if you still need to reset your password.",
};

// Only a SHA-256 hash of the emailed token is stored.
function hashResetToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// Looks up a token from the reset link. Returns { record } or { reason }.
async function findResetToken(token, db = prisma) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return { reason: "invalid" };
  const record = await db.passwordResetToken.findUnique({ where: { tokenHash: hashResetToken(token) } });
  if (!record) return { reason: "invalid" };
  if (record.used) return { reason: "used" };
  if (record.expiresAt <= new Date()) return { reason: "expired" };
  return { record };
}

function resetEmail(name, link) {
  const text = [
    `Hi ${name},`,
    "",
    "We received a request to reset the password for your Credify account.",
    `Reset it here (the link works for 1 hour and only once):`,
    link,
    "",
    "If you didn't ask for this, you can ignore this email; your password won't change.",
  ].join("\n");
  const html = `
    <p>Hi ${escapeHtml(name)},</p>
    <p>We received a request to reset the password for your Credify account.</p>
    <p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#2563EB;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">Reset your password</a></p>
    <p style="color:#64748b;font-size:13px">This link works for 1 hour and can only be used once.<br>
    If the button doesn't work, copy this into your browser:<br>${link}</p>
    <p style="color:#64748b;font-size:13px">If you didn't ask for this, you can ignore this email; your password won't change.</p>`;
  return { text, html };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// POST /api/auth/forgot-password { email } — same response whether or not the account exists.
async function forgotPassword(req, res) {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
    if (!email) return res.status(400).json({ error: "Enter your email address." });

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true, name: true, email: true },
    });

    if (user) {
      const token = crypto.randomBytes(32).toString("hex");
      await prisma.$transaction([
        // Only the newest link works: earlier unused ones are retired.
        prisma.passwordResetToken.updateMany({ where: { userId: user.id, used: false }, data: { used: true } }),
        prisma.passwordResetToken.create({
          data: { userId: user.id, tokenHash: hashResetToken(token), expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS) },
        }),
      ]);
      const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "");
      const link = `${clientUrl}/reset-password?token=${token}`;
      // Sent in the background so the response (and its timing) is the same either way.
      sendMail({ to: user.email, subject: "Reset your Credify password", ...resetEmail(user.name, link) })
        .then((info) => console.log(`Password reset email for user ${user.id} accepted by the mail server (${info.messageId}).`))
        .catch((err) => console.error(`Password reset email to user ${user.id} failed:`, err.message));
    }

    res.json({ message: FORGOT_PASSWORD_MESSAGE });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not process the request. Please try again." });
  }
}

// POST /api/auth/reset-password/check { token } — lets the reset page say up front
// whether the link still works. (POST so the token stays out of URLs and logs.)
async function checkResetToken(req, res) {
  try {
    const { reason } = await findResetToken(req.body?.token);
    if (reason) return res.status(400).json({ error: RESET_TOKEN_ERRORS[reason], reason });
    res.json({ valid: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not check the reset link." });
  }
}

// POST /api/auth/reset-password { token, newPassword }
async function resetPassword(req, res) {
  try {
    const { token, newPassword } = req.body || {};
    if (typeof newPassword !== "string" || newPassword.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters.` });
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);

    const result = await prisma.$transaction(async (tx) => {
      const { record, reason } = await findResetToken(token, tx);
      if (reason) return { reason };
      // Claim the token first so two requests can't both use it.
      const claimed = await tx.passwordResetToken.updateMany({ where: { id: record.id, used: false }, data: { used: true } });
      if (claimed.count === 0) return { reason: "used" };
      await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
      // Any other outstanding links for this account stop working too.
      await tx.passwordResetToken.updateMany({ where: { userId: record.userId, used: false }, data: { used: true } });
      return { ok: true };
    });

    if (result.reason) return res.status(400).json({ error: RESET_TOKEN_ERRORS[result.reason], reason: result.reason });
    res.json({ message: "Your password has been reset. You can now log in with your new password." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not reset your password." });
  }
}

module.exports = { register, login, me, changePassword, forgotPassword, checkResetToken, resetPassword };