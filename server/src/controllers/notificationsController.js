const prisma = require("../lib/prisma");

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const EXPIRING_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

// "Job expiring" notifications are created lazily, when a recruiter's
// notifications are read: one per Active job whose deadline is within 3 days.
// The job's edit page is the link, which is also how an existing one is found,
// so each job gets it once. The badge and the list load together, so checks for
// the same recruiter share one run instead of racing to create duplicates.
const expiringChecks = new Map();
function ensureExpiringJobNotifications(user) {
  if (user.role !== "RECRUITER") return Promise.resolve();
  if (expiringChecks.has(user.userId)) return expiringChecks.get(user.userId);
  const run = (async () => {
    const recruiter = await prisma.user.findUnique({ where: { id: user.userId }, select: { pushNotifications: true } });
    if (!recruiter?.pushNotifications) return;
    const now = new Date();
    const jobs = await prisma.job.findMany({
      where: { recruiterId: user.userId, status: "Active", deadline: { gt: now, lte: new Date(now.getTime() + EXPIRING_WINDOW_MS) } },
      select: { id: true, title: true, deadline: true },
    });
    for (const job of jobs) {
      const link = `/recruiter/jobs/edit/${job.id}`;
      const exists = await prisma.notification.findFirst({ where: { userId: user.userId, type: "job_expiring", link }, select: { id: true } });
      if (exists) continue;
      const days = Math.max(1, Math.ceil((job.deadline - now) / (24 * 60 * 60 * 1000)));
      await prisma.notification.create({
        data: {
          userId: user.userId,
          type: "job_expiring",
          title: "Job posting expiring soon",
          detail: `"${job.title}" closes in ${days} day${days === 1 ? "" : "s"}. Extend the deadline if you still need applicants.`,
          link,
        },
      });
    }
  })()
    .catch((err) => console.error("Could not check expiring jobs:", err.message))
    .finally(() => expiringChecks.delete(user.userId));
  expiringChecks.set(user.userId, run);
  return run;
}

// GET /api/notifications?limit= — the caller's own, newest first.
async function listNotifications(req, res) {
  try {
    await ensureExpiringJobNotifications(req.user);
    const requested = Number.parseInt(req.query.limit, 10);
    const take = Number.isInteger(requested) && requested > 0 ? Math.min(requested, MAX_LIMIT) : DEFAULT_LIMIT;
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user.userId },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take,
      select: { id: true, type: true, title: true, detail: true, link: true, read: true, createdAt: true },
    });
    res.json(notifications);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not load notifications." });
  }
}

// GET /api/notifications/unread-count — for the bell's badge.
async function unreadCount(req, res) {
  try {
    await ensureExpiringJobNotifications(req.user);
    const count = await prisma.notification.count({ where: { userId: req.user.userId, read: false } });
    res.json({ count });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not count notifications." });
  }
}

// PUT /api/notifications/:id/read — own notifications only (404 otherwise).
async function markRead(req, res) {
  try {
    const updated = await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user.userId },
      data: { read: true },
    });
    if (updated.count === 0) return res.status(404).json({ error: "Notification not found." });
    res.json({ id: req.params.id, read: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not update the notification." });
  }
}

// PUT /api/notifications/read-all
async function markAllRead(req, res) {
  try {
    const updated = await prisma.notification.updateMany({
      where: { userId: req.user.userId, read: false },
      data: { read: true },
    });
    res.json({ updated: updated.count });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not update notifications." });
  }
}

module.exports = { listNotifications, unreadCount, markRead, markAllRead };
