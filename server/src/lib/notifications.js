const prisma = require("./prisma");

// Creates the same notification for each recipient whose push notifications are on
// (the Settings page preference). Never throws: a failed notification must not
// break the action that caused it. Returns how many were created.
async function notify(userIds, { type, title, detail, link = null }) {
  try {
    const ids = [...new Set(userIds)].filter(Boolean);
    if (ids.length === 0) return 0;
    const recipients = await prisma.user.findMany({
      where: { id: { in: ids }, pushNotifications: true },
      select: { id: true },
    });
    if (recipients.length === 0) return 0;
    const created = await prisma.notification.createMany({
      data: recipients.map((u) => ({ userId: u.id, type, title, detail, link })),
    });
    return created.count;
  } catch (err) {
    console.error(`Could not create "${type}" notifications:`, err.message);
    return 0;
  }
}

// Every active admin, optionally leaving one out (e.g. the admin who caused it).
async function notifyAdmins(payload, { except } = {}) {
  try {
    const admins = await prisma.user.findMany({
      where: { role: "ADMIN", isActive: true, ...(except ? { id: { not: except } } : {}) },
      select: { id: true },
    });
    return notify(admins.map((a) => a.id), payload);
  } catch (err) {
    console.error(`Could not notify admins ("${payload.type}"):`, err.message);
    return 0;
  }
}

// Short single-line preview of free text.
function preview(text, max = 80) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

module.exports = { notify, notifyAdmins, preview };
