const fs = require("fs/promises");
const path = require("path");
const prisma = require("../lib/prisma");
const { AVATAR_DIR, AVATAR_PUBLIC_PATH } = require("../lib/uploads");

const THEMES = ["light", "dark", "system"];
const PREFERENCE_FLAGS = ["emailNotifications", "pushNotifications", "assessmentReminders", "marketingEmails"];
const SETTINGS_SELECT = {
  name: true,
  email: true,
  theme: true,
  emailNotifications: true,
  pushNotifications: true,
  assessmentReminders: true,
  marketingEmails: true,
  twoFactorEnabled: true, // read-only here; changed through PUT /api/auth/2fa
  avatarUrl: true, // read-only here; changed through POST/DELETE /api/users/me/avatar
  phone: true,
  linkedinUrl: true,
  githubUrl: true,
};

// Contact details for candidates and recruiters (admin accounts don't have them).
const CONTACT_FIELDS = ["phone", "linkedinUrl", "githubUrl"];

// Profile links: empty or null clears the link; anything else must be on the
// right site.
const LINK_FIELDS = {
  linkedinUrl: {
    prefixes: ["https://www.linkedin.com/", "https://linkedin.com/"],
    error: "linkedinUrl must be a LinkedIn link starting with https://www.linkedin.com/ or https://linkedin.com/.",
  },
  githubUrl: {
    prefixes: ["https://github.com/"],
    error: "githubUrl must be a GitHub link starting with https://github.com/.",
  },
};

// Profile pictures: one image, up to 2 MB.
const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const AVATAR_EXTENSIONS = ["jpg", "jpeg", "png", "webp"];
// What the file's first bytes must be for each extension, so a file only gets
// saved (and later served) as an image if it really is one.
const AVATAR_SIGNATURES = {
  jpg: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  png: (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  webp: (b) => b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP",
};
AVATAR_SIGNATURES.jpeg = AVATAR_SIGNATURES.jpg;
const AVATAR_TYPE_ERROR = "The profile picture must be a JPG, PNG or WebP image.";

// GET /api/users/me/settings (any signed-in role). The email is read-only:
// there's no email-change flow.
async function getMySettings(req, res) {
  try {
    const settings = await prisma.user.findUnique({ where: { id: req.user.userId }, select: SETTINGS_SELECT });
    if (!settings) return res.status(404).json({ error: "User not found." });
    res.json(settings);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not load your settings." });
  }
}

// PUT /api/users/me/settings — name, theme, notification preferences, phone and
// profile links (candidates and recruiters only); only the fields sent. Passwords
// go through POST /api/auth/change-password, the picture through /api/users/me/avatar.
async function updateMySettings(req, res) {
  try {
    const body = req.body || {};
    // Admin accounts have no phone number or social links: refuse them outright
    // rather than saving the rest of the request.
    if (req.user.role === "ADMIN" && CONTACT_FIELDS.some((f) => body[f] !== undefined)) {
      return res.status(400).json({ error: "Admin accounts don't have a phone number or social links." });
    }
    const data = {};
    if (body.name !== undefined) {
      if (typeof body.name !== "string" || !body.name.trim()) {
        return res.status(400).json({ error: "name cannot be empty." });
      }
      data.name = body.name.trim();
    }
    if (body.theme !== undefined) {
      if (!THEMES.includes(body.theme)) return res.status(400).json({ error: `theme must be one of: ${THEMES.join(", ")}.` });
      data.theme = body.theme;
    }
    for (const f of PREFERENCE_FLAGS) {
      if (body[f] === undefined) continue;
      if (typeof body[f] !== "boolean") return res.status(400).json({ error: `${f} must be true or false.` });
      data[f] = body[f];
    }
    if (body.phone !== undefined) {
      // Any text: no format rules, as numbers are written in many ways. Empty clears it.
      if (body.phone !== null && typeof body.phone !== "string") {
        return res.status(400).json({ error: "phone must be text (or null)." });
      }
      data.phone = body.phone === null || !body.phone.trim() ? null : body.phone.trim();
    }
    for (const [f, rule] of Object.entries(LINK_FIELDS)) {
      if (body[f] === undefined) continue;
      if (body[f] !== null && typeof body[f] !== "string") return res.status(400).json({ error: rule.error });
      const url = body[f] === null ? "" : body[f].trim();
      if (url && !rule.prefixes.some((p) => url.toLowerCase().startsWith(p))) {
        return res.status(400).json({ error: rule.error });
      }
      data[f] = url || null;
    }
    if (Object.keys(data).length === 0) {
      return res.status(400).json({
        error: `Provide at least one of: name, theme, ${PREFERENCE_FLAGS.join(", ")}, phone, ${Object.keys(LINK_FIELDS).join(", ")}.`,
      });
    }
    const settings = await prisma.user.update({ where: { id: req.user.userId }, data, select: SETTINGS_SELECT });
    res.json(settings);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not save your settings." });
  }
}

// Deletes a saved profile picture given its public path. Only ever touches files
// in the avatars folder; a file that's already gone is fine.
async function deleteAvatarFile(avatarUrl) {
  if (!avatarUrl || !avatarUrl.startsWith(`${AVATAR_PUBLIC_PATH}/`)) return;
  try {
    await fs.unlink(path.join(AVATAR_DIR, path.basename(avatarUrl)));
  } catch (err) {
    if (err.code !== "ENOENT") console.error(err);
  }
}

// POST /api/users/me/avatar — multipart form with one image in the "avatar"
// field (the size limit is enforced while it's received, in the route). Replaces
// any previous picture and returns the settings, as GET /me/settings does.
async function uploadAvatar(req, res) {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ error: "Choose an image to upload (form field \"avatar\")." });
    if (file.size > AVATAR_MAX_BYTES) return res.status(400).json({ error: "The profile picture must be 2 MB or smaller." });
    const ext = path.extname(file.originalname || "").slice(1).toLowerCase();
    if (!AVATAR_EXTENSIONS.includes(ext) || !AVATAR_SIGNATURES[ext](file.buffer)) {
      return res.status(400).json({ error: AVATAR_TYPE_ERROR });
    }

    const userId = req.user.userId;
    const existing = await prisma.user.findUnique({ where: { id: userId }, select: { avatarUrl: true } });
    if (!existing) return res.status(404).json({ error: "User not found." });

    const filename = `${userId}-${Date.now()}.${ext}`;
    await fs.writeFile(path.join(AVATAR_DIR, filename), file.buffer);
    let settings;
    try {
      settings = await prisma.user.update({
        where: { id: userId },
        data: { avatarUrl: `${AVATAR_PUBLIC_PATH}/${filename}` },
        select: SETTINGS_SELECT,
      });
    } catch (err) {
      await deleteAvatarFile(`${AVATAR_PUBLIC_PATH}/${filename}`); // don't leave an orphan behind
      throw err;
    }
    // Only now that the new picture is saved is the old one removed.
    await deleteAvatarFile(existing.avatarUrl);
    res.json(settings);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not save your profile picture." });
  }
}

// DELETE /api/users/me/avatar — removes the picture (if any) and returns the settings.
async function removeAvatar(req, res) {
  try {
    const userId = req.user.userId;
    const existing = await prisma.user.findUnique({ where: { id: userId }, select: { avatarUrl: true } });
    if (!existing) return res.status(404).json({ error: "User not found." });
    const settings = await prisma.user.update({ where: { id: userId }, data: { avatarUrl: null }, select: SETTINGS_SELECT });
    await deleteAvatarFile(existing.avatarUrl);
    res.json(settings);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not remove your profile picture." });
  }
}

module.exports = { getMySettings, updateMySettings, uploadAvatar, removeAvatar, AVATAR_MAX_BYTES, AVATAR_TYPE_ERROR };
