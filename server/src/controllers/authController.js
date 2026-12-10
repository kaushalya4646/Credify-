const crypto = require("crypto");
const bcrypt = require("bcrypt");
const prisma = require("../lib/prisma");
const jwt = require("jsonwebtoken");
const { getSettings } = require("../lib/settings");
const { sendMail, isEmailConfigured } = require("../lib/mailer");
const { normalizeEmail } = require("../lib/emailAddress");

const SIGNUP_ROLES = ["CANDIDATE", "RECRUITER"];

async function register(req, res) {
  try {
    const { email, password, name, role } = req.body;

    if (!email || !password || !name || !role) {
      return res.status(400).json({ error: "Email, password, name, and role are required." });
    }
    // Public sign-up only creates candidates and recruiters. Admin accounts are
    // created with the one-time bootstrap script (npm run create-admin).
    if (!SIGNUP_ROLES.includes(role)) {
      return res.status(400).json({ error: `role must be one of: ${SIGNUP_ROLES.join(", ")}.` });
    }
    if (typeof email !== "string" || !EMAIL_PATTERN.test(email.trim())) {
      return res.status(400).json({ error: "Enter a valid email address." });
    }

    const settings = await getSettings();
    if (!settings.allowRegistration) {
      return res.status(403).json({ error: "Registration is currently closed. Please try again later." });
    }
    if (role === "RECRUITER" && !settings.allowRecruiterRegistration) {
      return res.status(403).json({ error: "Recruiter registration is currently closed." });
    }

    // Stored in lower case, so an address that differs only by letter case counts as taken.
    const normalizedEmail = normalizeEmail(email);
    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingUser) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        name,
        role,
        ...(role === "CANDIDATE" ? { candidateProfile: { create: {} } } : {}),
        ...(role === "RECRUITER" ? { recruiterProfile: { create: {} } } : {}),
      },
    });

    // The account exists either way; if the email can't be sent, the "check your
    // email" screen lets them fix the address and resend.
    let emailSent = true;
    try {
      const info = await sendMail(await createEmailVerification(user));
      console.log(`Verification email for user ${user.id} accepted by the mail server (${info.messageId}).`);
    } catch (err) {
      emailSent = false;
      console.error(`Verification email for user ${user.id} failed:`, err.message);
    }

    // No session here: the user signs in after verifying (unless an admin has
    // turned "Require email verification" off).
    res.status(201).json({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      requiresVerification: settings.requireEmailVerification,
      emailSent,
      pendingToken: pendingVerificationToken(user),
      message: emailSent
        ? `We've sent a verification link to ${user.email}.`
        : `Your account was created, but we couldn't send the verification email to ${user.email}. Check the address and send it again.`,
    });
  } catch (err) {
    // Someone registered the same address at the same moment.
    if (err.code === "P2002") return res.status(409).json({ error: "An account with this email already exists." });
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

    // Emails are stored in lower case, so any letter case the person types matches.
    const user = await prisma.user.findUnique({ where: { email: normalizeEmail(email) } });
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

    // Unverified email: no session. Also checked after the password, so it
    // doesn't reveal anything about accounts the caller can't sign in to.
    if (settings.requireEmailVerification && !user.emailVerified) {
      return res.status(403).json(emailNotVerified(user));
    }

    // Two-factor accounts get a short-lived "pending" token and an emailed code
    // instead of a session; POST /api/auth/verify-2fa finishes signing in.
    if (user.twoFactorEnabled) {
      let expiresAt;
      try {
        expiresAt = await issueTwoFactorCode(user);
      } catch (err) {
        console.error(`Sign-in code email for user ${user.id} failed:`, err.message);
        return res.status(502).json({ error: "We couldn't send your sign-in code. Please try again." });
      }
      return res.json({ requires2FA: true, pendingToken: pendingTokenFor(user), email: maskEmail(user.email), expiresAt });
    }

    res.json(loginResponse(user, settings));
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
      avatarUrl: user.avatarUrl,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong." });
  }
}

const MIN_PASSWORD_LENGTH = 8;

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

// invite: the welcome email for a new admin (same link/page, set-your-password wording).
function inviteEmail(name, link, inviterName) {
  const by = inviterName ? `${inviterName} has added you` : "You've been added";
  const text = [
    `Hi ${name},`,
    "",
    `${by} as an administrator on Credify.`,
    "Set your password to get started (the link works for 1 hour and only once):",
    link,
    "",
    "If the link has expired, use \"Forgot password\" on the login page with this email address.",
    "If you weren't expecting this, you can ignore this email.",
  ].join("\n");
  const html = `
    <p>Hi ${escapeHtml(name)},</p>
    <p>${escapeHtml(by)} as an administrator on Credify. Set your password to get started.</p>
    <p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#2563EB;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">Set your password</a></p>
    <p style="color:#64748b;font-size:13px">This link works for 1 hour and can only be used once. If it has expired, use "Forgot password" on the login page with this email address.<br>
    If the button doesn't work, copy this into your browser:<br>${link}</p>
    <p style="color:#64748b;font-size:13px">If you weren't expecting this, you can ignore this email.</p>`;
  return { text, html };
}

function resetEmail(name, link, { byAdmin = false } = {}) {
  const intro = byAdmin
    ? "A Credify administrator started a password reset for your account."
    : "We received a request to reset the password for your Credify account.";
  const text = [
    `Hi ${name},`,
    "",
    intro,
    `Reset it here (the link works for 1 hour and only once):`,
    link,
    "",
    "If you didn't ask for this, you can ignore this email; your password won't change.",
  ].join("\n");
  const html = `
    <p>Hi ${escapeHtml(name)},</p>
    <p>${intro}</p>
    <p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#2563EB;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">Reset your password</a></p>
    <p style="color:#64748b;font-size:13px">This link works for 1 hour and can only be used once.<br>
    If the button doesn't work, copy this into your browser:<br>${link}</p>
    <p style="color:#64748b;font-size:13px">If you didn't ask for this, you can ignore this email; your password won't change.</p>`;
  return { text, html };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// Creates a fresh reset token for the user (retiring any earlier unused ones) and
// returns the email to send. Shared by "Forgot password", the admin's reset action
// and new-admin invites (invite: true -> welcome email, same link and page).
async function createPasswordReset(user, { byAdmin = false, invite = false, inviterName = null } = {}) {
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
  if (invite) {
    return { to: user.email, subject: "You've been added as an admin on Credify — set your password to get started", ...inviteEmail(user.name, link, inviterName) };
  }
  return { to: user.email, subject: "Reset your Credify password", ...resetEmail(user.name, link, { byAdmin }) };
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
      const email = await createPasswordReset(user);
      // Sent in the background so the response (and its timing) is the same either way.
      sendMail(email)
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
      // Following an emailed link proves they own the address, so it counts as
      // verifying it (this is also how invited admins get verified).
      await tx.user.update({ where: { id: record.userId }, data: { passwordHash, emailVerified: true, emailVerifiedAt: new Date() } });
      // Any other outstanding links for this account stop working too.
      await tx.passwordResetToken.updateMany({ where: { userId: record.userId, used: false }, data: { used: true } });
      await tx.emailVerificationToken.updateMany({ where: { userId: record.userId, used: false }, data: { used: true } });
      return { ok: true };
    });

    if (result.reason) return res.status(400).json({ error: RESET_TOKEN_ERRORS[result.reason], reason: result.reason });
    res.json({ message: "Your password has been reset. You can now log in with your new password." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not reset your password." });
  }
}

// ---- Two-factor authentication (emailed 6-digit code) ----

const TWO_FACTOR_CODE_TTL_MS = 5 * 60 * 1000; // matches the countdown on the verify page
const PENDING_2FA_TTL = "10m";
const MAX_CODE_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 30 * 1000;
const PENDING_EXPIRED = { error: "Your sign-in has expired. Please log in again.", code: "PENDING_2FA_EXPIRED" };

// "kaushalya@gmail.com" -> "ka***@gmail.com": enough to recognise, not the full address.
function maskEmail(email) {
  const [local, domain] = String(email).split("@");
  return `${local.slice(0, 2)}***@${domain}`;
}

// The normal signed-in response: a session token plus the user.
function loginResponse(user, settings) {
  const token = jwt.sign({ userId: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: `${settings.sessionTimeoutMinutes}m`,
  });
  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      theme: user.theme, // applied app-wide as soon as they sign in
      avatarUrl: user.avatarUrl, // the profile picture shown in every header
    },
  };
}

// Same checks as login, repeated when 2FA finishes (an admin may have
// suspended the account or the platform may have gone into maintenance).
async function signInBlocked(user) {
  if (!user.isActive) {
    return { status: 403, body: { error: "This account has been suspended. Contact an administrator.", code: "ACCOUNT_SUSPENDED" } };
  }
  const settings = await getSettings();
  if (settings.platformDisabled && user.role !== "ADMIN") {
    return { status: 503, body: { error: "Credify is under maintenance. Please try again later.", code: "PLATFORM_DISABLED" } };
  }
  if (settings.requireEmailVerification && !user.emailVerified) {
    return { status: 403, body: emailNotVerified(user) };
  }
  return { settings };
}

// Retires any open codes, stores a new one (hashed) and emails it.
// Throws if the email can't be sent; the new code is removed in that case.
async function issueTwoFactorCode(user) {
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
  const expiresAt = new Date(Date.now() + TWO_FACTOR_CODE_TTL_MS);
  const [, created] = await prisma.$transaction([
    prisma.twoFactorCode.updateMany({ where: { userId: user.id, used: false }, data: { used: true } }),
    prisma.twoFactorCode.create({ data: { userId: user.id, codeHash: await bcrypt.hash(code, 10), expiresAt } }),
  ]);
  try {
    await sendMail({
      to: user.email,
      subject: "Your Credify sign-in code",
      text: [
        `Hi ${user.name},`,
        "",
        `Your Credify sign-in code is: ${code}`,
        "",
        "It expires in 5 minutes and can only be used once.",
        "If you didn't just try to sign in, someone may know your password: change it from your Settings page.",
      ].join("\n"),
      html: `
        <p>Hi ${escapeHtml(user.name)},</p>
        <p>Your Credify sign-in code is:</p>
        <p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:12px 0">${code}</p>
        <p style="color:#64748b;font-size:13px">It expires in 5 minutes and can only be used once.<br>
        If you didn't just try to sign in, someone may know your password: change it from your Settings page.</p>`,
    });
  } catch (err) {
    await prisma.twoFactorCode.delete({ where: { id: created.id } }).catch(() => {});
    throw err;
  }
  console.log(`Sign-in code emailed for user ${user.id}.`);
  return expiresAt;
}

function pendingTokenFor(user) {
  return jwt.sign({ userId: user.id, purpose: "pending-2fa" }, process.env.JWT_SECRET, { expiresIn: PENDING_2FA_TTL });
}

// The user id inside a valid pending-2FA token, or null.
function readPendingToken(token) {
  try {
    const decoded = jwt.verify(String(token || ""), process.env.JWT_SECRET);
    return decoded.purpose === "pending-2fa" ? decoded.userId : null;
  } catch {
    return null;
  }
}

// POST /api/auth/verify-2fa { pendingToken, code }
async function verifyTwoFactor(req, res) {
  try {
    const { pendingToken, code } = req.body || {};
    const userId = readPendingToken(pendingToken);
    if (!userId) return res.status(401).json(PENDING_EXPIRED);
    if (typeof code !== "string" || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: "Enter the 6-digit code from your email." });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.twoFactorEnabled) return res.status(401).json(PENDING_EXPIRED);

    const latest = await prisma.twoFactorCode.findFirst({
      where: { userId, used: false },
      orderBy: { createdAt: "desc" },
    });
    if (!latest) {
      return res.status(400).json({ error: "This code is no longer valid. Request a new one.", code: "CODE_INVALID" });
    }
    if (latest.expiresAt <= new Date()) {
      return res.status(400).json({ error: "This code has expired. Request a new one.", code: "CODE_EXPIRED" });
    }
    if (!(await bcrypt.compare(code, latest.codeHash))) {
      // Count the miss; after too many, this code stops working.
      const attempts = latest.attempts + 1;
      await prisma.twoFactorCode.update({
        where: { id: latest.id },
        data: { attempts, ...(attempts >= MAX_CODE_ATTEMPTS ? { used: true } : {}) },
      });
      if (attempts >= MAX_CODE_ATTEMPTS) {
        return res.status(400).json({ error: "Too many incorrect codes. Request a new one.", code: "CODE_LOCKED" });
      }
      const left = MAX_CODE_ATTEMPTS - attempts;
      return res.status(400).json({ error: `That code is incorrect. ${left} attempt${left === 1 ? "" : "s"} left.`, code: "CODE_WRONG" });
    }

    // Use it up first, so the same code can't sign in twice.
    const claimed = await prisma.twoFactorCode.updateMany({ where: { id: latest.id, used: false }, data: { used: true } });
    if (claimed.count === 0) {
      return res.status(400).json({ error: "This code is no longer valid. Request a new one.", code: "CODE_INVALID" });
    }

    const blocked = await signInBlocked(user);
    if (blocked.status) return res.status(blocked.status).json(blocked.body);
    res.json(loginResponse(user, blocked.settings));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not verify your code." });
  }
}

// POST /api/auth/resend-2fa { pendingToken }
async function resendTwoFactor(req, res) {
  try {
    const userId = readPendingToken(req.body?.pendingToken);
    if (!userId) return res.status(401).json(PENDING_EXPIRED);
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.twoFactorEnabled) return res.status(401).json(PENDING_EXPIRED);

    const last = await prisma.twoFactorCode.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } });
    const waitMs = last ? RESEND_COOLDOWN_MS - (Date.now() - last.createdAt.getTime()) : 0;
    if (waitMs > 0) {
      const seconds = Math.ceil(waitMs / 1000);
      return res.status(429).json({ error: `Please wait ${seconds} second${seconds === 1 ? "" : "s"} before requesting another code.` });
    }

    let expiresAt;
    try {
      expiresAt = await issueTwoFactorCode(user);
    } catch (err) {
      console.error(`Sign-in code email for user ${user.id} failed:`, err.message);
      return res.status(502).json({ error: "We couldn't send a new code. Please try again." });
    }
    res.json({ message: "We've sent you a new code.", email: maskEmail(user.email), expiresAt });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not send a new code." });
  }
}

// ---- Change password, confirmed by an emailed 6-digit code ----
// Step 1 (POST /change-password) checks the current password, emails a code and returns a
// short-lived pending token. Step 2 (POST /change-password/verify) checks the code and only
// then writes the new password. The new password's hash travels inside the pending token,
// encrypted (a signed JWT alone is readable by whoever holds it), so the plaintext is sent
// once and nothing about the new password is stored until the code is confirmed.

const PASSWORD_CHANGE_CODE_TTL_MS = 5 * 60 * 1000;
const PENDING_PASSWORD_CHANGE_TTL = "15m";
const PASSWORD_CHANGE_EXPIRED = {
  error: "This password change has expired. Please enter your passwords again.",
  code: "PASSWORD_CHANGE_EXPIRED",
};

function passwordChangeKey() {
  return crypto.createHash("sha256").update(`${process.env.JWT_SECRET}|pending-password-change`).digest();
}
// AES-256-GCM: "iv.tag.ciphertext" (base64url).
function sealNewPasswordHash(hash) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", passwordChangeKey(), iv);
  const data = Buffer.concat([cipher.update(hash, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}
function openNewPasswordHash(sealed) {
  const [iv, tag, data] = String(sealed || "").split(".").map((p) => Buffer.from(p, "base64url"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", passwordChangeKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

function pendingPasswordChangeToken(userId, newPasswordHash) {
  return jwt.sign(
    { userId, purpose: "pending-password-change", nph: sealNewPasswordHash(newPasswordHash) },
    process.env.JWT_SECRET,
    { expiresIn: PENDING_PASSWORD_CHANGE_TTL },
  );
}
// { newPasswordHash } from a valid pending token for this user, or null.
function readPendingPasswordChange(token, userId) {
  try {
    const decoded = jwt.verify(String(token || ""), process.env.JWT_SECRET);
    if (decoded.purpose !== "pending-password-change" || decoded.userId !== userId) return null;
    return { newPasswordHash: openNewPasswordHash(decoded.nph) };
  } catch {
    return null;
  }
}

// Retires any open codes, stores a new one (hashed) and emails it. Throws if the
// email can't be sent; the new code is removed in that case.
async function issuePasswordChangeCode(user) {
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
  const expiresAt = new Date(Date.now() + PASSWORD_CHANGE_CODE_TTL_MS);
  const [, created] = await prisma.$transaction([
    prisma.passwordChangeCode.updateMany({ where: { userId: user.id, used: false }, data: { used: true } }),
    prisma.passwordChangeCode.create({ data: { userId: user.id, codeHash: await bcrypt.hash(code, 10), expiresAt } }),
  ]);
  try {
    await sendMail({
      to: user.email,
      subject: "Confirm your Credify password change",
      text: [
        `Hi ${user.name},`,
        "",
        `Your code to confirm changing your Credify password is: ${code}`,
        "",
        "It expires in 5 minutes and can only be used once. Your password won't change until you enter it.",
        "If you didn't try to change your password, don't share this code: someone may know your current password.",
      ].join("\n"),
      html: `
        <p>Hi ${escapeHtml(user.name)},</p>
        <p>Your code to confirm changing your Credify password is:</p>
        <p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:12px 0">${code}</p>
        <p style="color:#64748b;font-size:13px">It expires in 5 minutes and can only be used once. Your password won't change until you enter it.<br>
        If you didn't try to change your password, don't share this code: someone may know your current password.</p>`,
    });
  } catch (err) {
    await prisma.passwordChangeCode.delete({ where: { id: created.id } }).catch(() => {});
    throw err;
  }
  console.log(`Password change code emailed for user ${user.id}.`);
  return expiresAt;
}

// POST /api/auth/change-password { currentPassword, newPassword } (signed in) — step 1.
// Nothing changes yet: a code is emailed and a pending token returned.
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

    const newPasswordHash = await bcrypt.hash(newPassword, 10);
    let expiresAt;
    try {
      expiresAt = await issuePasswordChangeCode(user);
    } catch (err) {
      console.error(`Password change code email for user ${user.id} failed:`, err.message);
      return res.status(502).json({ error: "We couldn't send your confirmation code, so your password hasn't been changed. Please try again." });
    }

    res.json({
      requiresCode: true,
      pendingToken: pendingPasswordChangeToken(user.id, newPasswordHash),
      email: maskEmail(user.email),
      expiresAt,
      message: "We've emailed you a code to confirm the change.",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not change password." });
  }
}

// POST /api/auth/change-password/verify { pendingToken, code } (signed in) — step 2.
async function verifyPasswordChange(req, res) {
  try {
    const { pendingToken, code } = req.body || {};
    const userId = req.user.userId;
    const pending = readPendingPasswordChange(pendingToken, userId);
    if (!pending) return res.status(400).json(PASSWORD_CHANGE_EXPIRED);
    if (typeof code !== "string" || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: "Enter the 6-digit code from your email." });
    }

    const latest = await prisma.passwordChangeCode.findFirst({
      where: { userId, used: false },
      orderBy: { createdAt: "desc" },
    });
    if (!latest) {
      return res.status(400).json({ error: "This code is no longer valid. Request a new one.", code: "CODE_INVALID" });
    }
    if (latest.expiresAt <= new Date()) {
      return res.status(400).json({ error: "This code has expired. Request a new one.", code: "CODE_EXPIRED" });
    }
    if (!(await bcrypt.compare(code, latest.codeHash))) {
      // Count the miss; after too many, this code stops working.
      const attempts = latest.attempts + 1;
      await prisma.passwordChangeCode.update({
        where: { id: latest.id },
        data: { attempts, ...(attempts >= MAX_CODE_ATTEMPTS ? { used: true } : {}) },
      });
      if (attempts >= MAX_CODE_ATTEMPTS) {
        return res.status(400).json({ error: "Too many incorrect codes. Request a new one.", code: "CODE_LOCKED" });
      }
      const left = MAX_CODE_ATTEMPTS - attempts;
      return res.status(400).json({ error: `That code is incorrect. ${left} attempt${left === 1 ? "" : "s"} left.`, code: "CODE_WRONG" });
    }

    // Use the code up and write the new password together, so the same code can't apply twice.
    const changed = await prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordChangeCode.updateMany({ where: { id: latest.id, used: false }, data: { used: true } });
      if (claimed.count === 0) return false;
      await tx.user.update({ where: { id: userId }, data: { passwordHash: pending.newPasswordHash } });
      return true;
    });
    if (!changed) {
      return res.status(400).json({ error: "This code is no longer valid. Request a new one.", code: "CODE_INVALID" });
    }
    res.json({ message: "Your password has been changed." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not verify your code." });
  }
}

// POST /api/auth/change-password/resend { pendingToken } (signed in)
async function resendPasswordChange(req, res) {
  try {
    const userId = req.user.userId;
    if (!readPendingPasswordChange(req.body?.pendingToken, userId)) return res.status(400).json(PASSWORD_CHANGE_EXPIRED);
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(404).json({ error: "User not found." });

    const last = await prisma.passwordChangeCode.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } });
    const waitMs = last ? RESEND_COOLDOWN_MS - (Date.now() - last.createdAt.getTime()) : 0;
    if (waitMs > 0) {
      const seconds = Math.ceil(waitMs / 1000);
      return res.status(429).json({ error: `Please wait ${seconds} second${seconds === 1 ? "" : "s"} before requesting another code.` });
    }

    let expiresAt;
    try {
      expiresAt = await issuePasswordChangeCode(user);
    } catch (err) {
      console.error(`Password change code email for user ${user.id} failed:`, err.message);
      return res.status(502).json({ error: "We couldn't send a new code. Please try again." });
    }
    res.json({ message: "We've sent you a new code.", email: maskEmail(user.email), expiresAt });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not send a new code." });
  }
}

// ---- Email verification (link emailed at registration) ----
// Same storage pattern as password reset links: only a SHA-256 hash of the
// emailed token is stored, with an expiry; it works once, and issuing a new one
// retires the older ones. Registration (and a login refused because the email
// isn't verified) returns a short-lived pending token, like two-factor sign-in,
// which is what lets the user resend the email or correct a mistyped address.

const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const PENDING_VERIFICATION_TTL = "1h";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VERIFICATION_TOKEN_ERRORS = {
  invalid: "This verification link isn't valid. Log in to request a new one.",
  expired: "This verification link has expired. Log in to request a new one.",
  used: "This verification link has already been used. If your email address is verified, you can log in.",
};
const VERIFICATION_SESSION_EXPIRED = {
  error: "This page has expired. Log in again to get a new verification email.",
  code: "VERIFICATION_SESSION_EXPIRED",
};

// The response for a correct password on an account whose email isn't verified yet.
// The full address is shown (they just proved the password) so a typo is easy to spot.
function emailNotVerified(user) {
  return {
    error: `Please verify your email address before logging in. We sent a verification link to ${user.email}.`,
    code: "EMAIL_NOT_VERIFIED",
    email: user.email,
    pendingToken: pendingVerificationToken(user),
  };
}

function pendingVerificationToken(user) {
  return jwt.sign({ userId: user.id, purpose: "pending-email-verification" }, process.env.JWT_SECRET, {
    expiresIn: PENDING_VERIFICATION_TTL,
  });
}
// The user id inside a valid pending-verification token, or null.
function readPendingVerification(token) {
  try {
    const decoded = jwt.verify(String(token || ""), process.env.JWT_SECRET);
    return decoded.purpose === "pending-email-verification" ? decoded.userId : null;
  } catch {
    return null;
  }
}

// Looks up a token from the verification link. Returns { record } or { reason }.
async function findVerificationToken(token, db = prisma) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return { reason: "invalid" };
  const record = await db.emailVerificationToken.findUnique({ where: { tokenHash: hashResetToken(token) } });
  if (!record) return { reason: "invalid" };
  if (record.used) return { reason: "used" };
  if (record.expiresAt <= new Date()) return { reason: "expired" };
  return { record };
}

function verificationEmail(name, link) {
  const text = [
    `Hi ${name},`,
    "",
    "Welcome to Credify! Please confirm this is your email address by opening this link (it works for 24 hours and only once):",
    link,
    "",
    "You'll be able to log in once your email address is verified.",
    "If you didn't create a Credify account, you can ignore this email.",
  ].join("\n");
  const html = `
    <p>Hi ${escapeHtml(name)},</p>
    <p>Welcome to Credify! Please confirm this is your email address. You'll be able to log in once it's verified.</p>
    <p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#2563EB;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">Verify your email</a></p>
    <p style="color:#64748b;font-size:13px">This link works for 24 hours and can only be used once.<br>
    If the button doesn't work, copy this into your browser:<br>${link}</p>
    <p style="color:#64748b;font-size:13px">If you didn't create a Credify account, you can ignore this email.</p>`;
  return { text, html };
}

// Creates a fresh verification token (retiring any earlier unused ones) and
// returns the email to send.
async function createEmailVerification(user) {
  const token = crypto.randomBytes(32).toString("hex");
  await prisma.$transaction([
    prisma.emailVerificationToken.updateMany({ where: { userId: user.id, used: false }, data: { used: true } }),
    prisma.emailVerificationToken.create({
      data: { userId: user.id, tokenHash: hashResetToken(token), expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS) },
    }),
  ]);
  const clientUrl = (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "");
  const link = `${clientUrl}/verify-email?token=${token}`;
  return { to: user.email, subject: "Verify your email address for Credify", ...verificationEmail(user.name, link) };
}

// POST /api/auth/verify-email { token } — from the link in the email.
async function verifyEmail(req, res) {
  try {
    const result = await prisma.$transaction(async (tx) => {
      const { record, reason } = await findVerificationToken(req.body?.token, tx);
      if (reason) return { reason };
      // Claim the token first so two requests can't both use it.
      const claimed = await tx.emailVerificationToken.updateMany({ where: { id: record.id, used: false }, data: { used: true } });
      if (claimed.count === 0) return { reason: "used" };
      const user = await tx.user.update({ where: { id: record.userId }, data: { emailVerified: true, emailVerifiedAt: new Date() }, select: { email: true } });
      // Any other outstanding links for this account stop working too.
      await tx.emailVerificationToken.updateMany({ where: { userId: record.userId, used: false }, data: { used: true } });
      return { email: user.email };
    });

    if (result.reason) return res.status(400).json({ error: VERIFICATION_TOKEN_ERRORS[result.reason], reason: result.reason });
    res.json({ message: "Your email address is verified. You can now log in.", email: result.email });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not verify your email address." });
  }
}

// POST /api/auth/resend-verification { pendingToken, email? } — sends a new link.
// With a different email, the address is corrected first (only while unverified),
// so a typo at registration isn't permanent.
async function resendVerification(req, res) {
  try {
    const userId = readPendingVerification(req.body?.pendingToken);
    if (!userId) return res.status(401).json(VERIFICATION_SESSION_EXPIRED);
    let user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(401).json(VERIFICATION_SESSION_EXPIRED);
    if (user.emailVerified) {
      return res.status(400).json({ error: "Your email address is already verified. You can log in.", code: "ALREADY_VERIFIED" });
    }

    const requested = normalizeEmail(req.body?.email);
    const changing = requested !== "" && requested !== user.email.toLowerCase();
    if (changing) {
      if (!EMAIL_PATTERN.test(requested)) return res.status(400).json({ error: "Enter a valid email address." });
      const taken = await prisma.user.findFirst({
        where: { email: { equals: requested, mode: "insensitive" }, id: { not: user.id } },
        select: { id: true },
      });
      if (taken) return res.status(409).json({ error: "An account with this email already exists." });
    }

    const last = await prisma.emailVerificationToken.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } });
    const waitMs = last ? RESEND_COOLDOWN_MS - (Date.now() - last.createdAt.getTime()) : 0;
    if (waitMs > 0) {
      const seconds = Math.ceil(waitMs / 1000);
      return res.status(429).json({ error: `Please wait ${seconds} second${seconds === 1 ? "" : "s"} before requesting another email.` });
    }

    if (changing) {
      try {
        user = await prisma.user.update({ where: { id: user.id }, data: { email: requested } });
      } catch (err) {
        if (err.code === "P2002") return res.status(409).json({ error: "An account with this email already exists." });
        throw err;
      }
      console.log(`User ${user.id} corrected their unverified email address.`);
    }

    try {
      const info = await sendMail(await createEmailVerification(user));
      console.log(`Verification email for user ${user.id} accepted by the mail server (${info.messageId}).`);
    } catch (err) {
      console.error(`Verification email for user ${user.id} failed:`, err.message);
      return res.status(502).json({ error: "We couldn't send the verification email. Check the address and try again.", email: user.email });
    }
    res.json({ message: `We've sent a new verification link to ${user.email}.`, email: user.email });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not send a new verification email." });
  }
}

// PUT /api/auth/2fa { enabled, password } (signed in). Turning it on is
// immediate; turning it off needs the current password, so a hijacked
// session can't quietly remove the protection.
async function setTwoFactor(req, res) {
  try {
    const { enabled, password } = req.body || {};
    if (typeof enabled !== "boolean") return res.status(400).json({ error: "enabled must be true or false." });

    if (enabled) {
      // Without working email the user couldn't sign in again.
      if (!isEmailConfigured() && process.env.EMAIL_DISABLED !== "true") {
        return res.status(503).json({ error: "Two-factor authentication needs email sending to be set up on the server." });
      }
      await prisma.user.update({ where: { id: req.user.userId }, data: { twoFactorEnabled: true } });
      return res.json({ twoFactorEnabled: true });
    }

    if (typeof password !== "string" || !password) {
      return res.status(400).json({ error: "Enter your password to turn off two-factor authentication." });
    }
    const user = await prisma.user.findUnique({ where: { id: req.user.userId }, select: { passwordHash: true } });
    if (!user) return res.status(404).json({ error: "Account not found." });
    if (!(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: "Password is incorrect." });
    }
    await prisma.$transaction([
      prisma.user.update({ where: { id: req.user.userId }, data: { twoFactorEnabled: false } }),
      prisma.twoFactorCode.updateMany({ where: { userId: req.user.userId, used: false }, data: { used: true } }),
    ]);
    res.json({ twoFactorEnabled: false });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not update two-factor authentication." });
  }
}

module.exports = {
  createEmailVerification,
  verifyEmail,
  resendVerification,
  verifyPasswordChange,
  resendPasswordChange,
  createPasswordReset,
  register,
  login,
  me,
  changePassword,
  forgotPassword,
  checkResetToken,
  resetPassword,
  verifyTwoFactor,
  resendTwoFactor,
  setTwoFactor,
};