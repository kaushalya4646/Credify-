const prisma = require("../lib/prisma");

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
};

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

// PUT /api/users/me/settings — name, theme and notification preferences; only
// the fields sent. Passwords go through POST /api/auth/change-password.
async function updateMySettings(req, res) {
  try {
    const body = req.body || {};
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
    if (Object.keys(data).length === 0) {
      return res.status(400).json({ error: `Provide at least one of: name, theme, ${PREFERENCE_FLAGS.join(", ")}.` });
    }
    const settings = await prisma.user.update({ where: { id: req.user.userId }, data, select: SETTINGS_SELECT });
    res.json(settings);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not save your settings." });
  }
}

module.exports = { getMySettings, updateMySettings };
