const prisma = require("../lib/prisma");
const { notifyAdmins, preview } = require("../lib/notifications");

// Same list as the Feedback page.
const CATEGORIES = [
  "General feedback",
  "Bug report",
  "Feature request",
  "Assessment experience",
  "Something else",
];
const MAX_MESSAGE_LENGTH = 5000;

// POST /api/feedback (any signed-in user)
async function submitFeedback(req, res) {
  try {
    const { category, rating } = req.body || {};
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";

    if (!CATEGORIES.includes(category)) {
      return res.status(400).json({ error: `category must be one of: ${CATEGORIES.join(", ")}.` });
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: "rating must be a whole number from 1 to 5." });
    }
    if (!message) {
      return res.status(400).json({ error: "message cannot be empty." });
    }
    if (message.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({ error: `message can be at most ${MAX_MESSAGE_LENGTH} characters.` });
    }

    const feedback = await prisma.feedback.create({
      data: { userId: req.user.userId, category, rating, message },
    });
    const sender = await prisma.user.findUnique({ where: { id: req.user.userId }, select: { name: true } });
    await notifyAdmins(
      {
        type: "feedback_received",
        title: `New feedback: ${category}`,
        detail: `${rating}/5 from ${sender?.name ?? "a user"}: "${preview(message)}"`,
        link: "/admin/feedback",
      },
      { except: req.user.userId },
    );
    res.status(201).json(feedback);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not send your feedback." });
  }
}

// GET /api/admin/feedback?category=&rating= — newest first, with the sender.
async function listFeedback(req, res) {
  try {
    const where = {};
    const { category, rating } = req.query;
    if (category) {
      if (!CATEGORIES.includes(category)) {
        return res.status(400).json({ error: `category must be one of: ${CATEGORIES.join(", ")}.` });
      }
      where.category = category;
    }
    if (rating) {
      const r = Number(rating);
      if (!Number.isInteger(r) || r < 1 || r > 5) {
        return res.status(400).json({ error: "rating must be a whole number from 1 to 5." });
      }
      where.rating = r;
    }

    const feedback = await prisma.feedback.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      include: { user: { select: { id: true, name: true, email: true, role: true } } },
    });
    res.json(feedback);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not fetch feedback." });
  }
}

module.exports = { submitFeedback, listFeedback, CATEGORIES };
